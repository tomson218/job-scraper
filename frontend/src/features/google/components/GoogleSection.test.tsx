import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeGoogleStatus } from '@/test/googleFixtures';
import { db } from '@/test/mockDb';
import { renderRoute } from '@/test/render';

async function openGoogleSection(path = '/settings') {
	const r = renderRoute(path);
	await screen.findByDisplayValue(/C#\|\.NET/); // form loaded from /api/config
	const section = screen.getByRole('heading', { name: 'Google (Gmail and Calendar)' }).closest('section')!;
	return { ...r, section, form: section.closest('form')! };
}

const connectedAs = (email: string) => makeGoogleStatus({ connected: true, email });

describe('Settings → Google', () => {
	it('explains the setup with the redirect address until the OAuth client is saved', async () => {
		db.google.status = makeGoogleStatus({ configured: false });
		const { section } = await openGoogleSection();

		const steps = await within(section).findByRole('region', { name: 'How to set up Google' });

		const result = within(steps).getByText(db.google.status.redirect_uri).tagName;
		const expected = 'CODE';
		expect(result).toBe(expected);
	});

	it('offers to connect and hides the options before connecting', async () => {
		const { section } = await openGoogleSection();

		await within(section).findByRole('button', { name: 'Connect Google' });

		const result = within(section).queryByRole('switch', { name: 'Put interviews in Google Calendar' });
		expect(result).toBeNull();
	});

	it('saves what the connected account is used for', async () => {
		db.google.status = connectedAs('me@gmail.com');
		const { user, section, form } = await openGoogleSection();

		await user.click(await within(section).findByRole('switch', { name: 'Put interviews in Google Calendar' }));
		await user.click(within(section).getByRole('switch', { name: /offers that fit my CV best/ }));
		await user.click(within(form).getByRole('button', { name: 'Save' }));
		await waitFor(() => expect(db.config.google.calendar).toBe(true));

		const result = db.config.google;
		const expected = {
			top_offers: true,
			top_count: 10,
			calendar: true,
			scan_inbox: false,
			scan_days: 14,
			time_zone: 'Europe/Warsaw',
		};
		expect(result).toEqual(expected);
	});

	it('sends the top offers now', async () => {
		db.google.status = connectedAs('me@gmail.com');
		const { user, section } = await openGoogleSection();

		await user.click(await within(section).findByRole('button', { name: 'Send now' }));
		const toast = await screen.findByText('Top 3 offers sent to me@gmail.com');

		const result = { sent: db.google.topOffersSent, toast: !!toast };
		const expected = { sent: 1, toast: true };
		expect(result).toEqual(expected);
	});

	it('disconnects and offers to connect again', async () => {
		db.google.status = connectedAs('me@gmail.com');
		const { user, section } = await openGoogleSection();

		await within(section).findByText('Connected as me@gmail.com');
		await user.click(within(section).getByRole('button', { name: 'Disconnect' }));
		const connect = await within(section).findByRole('button', { name: 'Connect Google' });

		const result = { connected: db.google.status.connected, connectShown: !!connect };
		const expected = { connected: false, connectShown: true };
		expect(result).toEqual(expected);
	});

	it('tells the result of Google sign-in once and cleans the address', async () => {
		db.google.status = connectedAs('me@gmail.com');
		const { location } = await openGoogleSection('/settings?google=connected&email=me%40gmail.com');

		const toast = await screen.findByText('Google connected: me@gmail.com');

		const result = { toast: !!toast, address: location() };
		const expected = { toast: true, address: '/settings' };
		expect(result).toEqual(expected);
	});

	it('shows why connecting failed', async () => {
		await openGoogleSection('/settings?google=error&message=Google%3A%20access_denied');

		const result = await screen.findByText('Google not connected: Google: access_denied');

		expect(result).toBeTruthy();
	});
});
