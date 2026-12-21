import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeGoogleStatus, makeSuggestion } from '@/test/googleFixtures';
import { db } from '@/test/mockDb';
import { renderRoute } from '@/test/render';

async function openSuggestions() {
	db.google.status = makeGoogleStatus({ connected: true, email: 'me@gmail.com' });
	const r = renderRoute('/settings');
	const list = await screen.findByRole('region', { name: 'Interview suggestions' });
	return { ...r, list };
}

describe('Settings → Google → interview suggestions', () => {
	it('accepts a suggestion with the corrected date and adds it to the calendar', async () => {
		db.google.suggestions = [makeSuggestion({ id: 7 })];
		const { user, list } = await openSuggestions();

		const field = await within(list).findByLabelText(/Interview date and time/);
		fireEvent.change(field, { target: { value: '2026-12-24T15:00' } });
		await user.click(within(list).getByRole('button', { name: 'Accept' }));
		const calendarToast = await screen.findByText('Google Calendar updated');

		const result = { accepted: db.google.accepted[7], toast: !!calendarToast, left: db.google.suggestions };
		const expected = { accepted: '2026-12-24T15:00', toast: true, left: [] };
		expect(result).toEqual(expected);
	});

	it('fills a day without a time with 9:00 and says to check it', async () => {
		db.google.suggestions = [makeSuggestion({ interview_at: '2026-12-24' })];
		const { list } = await openSuggestions();

		const field = await within(list).findByLabelText(/Interview date and time/);

		const result = {
			value: (field as HTMLInputElement).value,
			hint: !!within(list).getByText(/no time in the e-mail/),
		};
		const expected = { value: '2026-12-24T09:00', hint: true };
		expect(result).toEqual(expected);
	});

	it('cannot accept before a date is typed', async () => {
		db.google.suggestions = [makeSuggestion({ interview_at: '' })];
		const { list } = await openSuggestions();

		const accept = await within(list).findByRole('button', { name: 'Accept' });

		expect(accept).toBeDisabled();
	});

	it('dismisses a suggestion', async () => {
		db.google.suggestions = [makeSuggestion({ id: 3 })];
		const { user, list } = await openSuggestions();

		await user.click(await within(list).findByRole('button', { name: 'Dismiss' }));
		await waitFor(() => expect(within(list).queryByText('Zaproszenie na rozmowę', { exact: false })).toBeNull());

		const result = db.google.suggestions;
		expect(result).toEqual([]);
	});

	it('reads Gmail now and lists what it found', async () => {
		db.google.found = [makeSuggestion({ id: 9, title: 'BI Developer', company: 'Delta' })];
		const { user, list } = await openSuggestions();

		await within(list).findByText(/No interview invitations waiting/);
		await user.click(within(list).getByRole('button', { name: 'Read Gmail now' }));
		const found = await within(list).findByText('BI Developer – Delta');

		const result = { found: !!found, toast: !!(await screen.findByText('Read 5 e-mails, 1 new suggestion')) };
		const expected = { found: true, toast: true };
		expect(result).toEqual(expected);
	});
});
