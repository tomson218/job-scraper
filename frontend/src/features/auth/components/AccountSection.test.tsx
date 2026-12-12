import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeUser, TEST_PASSWORD } from '@/test/fixtures';
import { renderRoute } from '@/test/render';
import { db } from '@/test/server';

async function openAccountSection() {
	const r = renderRoute('/settings');
	const heading = await screen.findByRole('heading', { name: 'Account' });
	return { ...r, section: heading.closest('section')! };
}

describe('Settings → Account', () => {
	it('shows who is logged in', async () => {
		const { section } = await openAccountSection();

		const result = within(section).getByText(makeUser().email).tagName;
		const expected = 'STRONG';

		expect(result).toBe(expected);
	});

	it('"Log in with another account" opens /login and returns to /settings afterwards', async () => {
		const { user, section, location } = await openAccountSection();

		await user.click(within(section).getByRole('button', { name: 'Log in with another account' }));
		await screen.findByRole('heading', { name: 'Log in' });
		const onLoginPage = { path: location(), loggedIn: db.user };
		await user.type(screen.getByLabelText('E-mail'), makeUser().email);
		await user.type(screen.getByLabelText('Password'), TEST_PASSWORD);
		await user.click(screen.getByRole('button', { name: 'Log in' }));
		await screen.findByRole('heading', { name: 'Account' });

		const result = { onLoginPage, afterLogin: location() };
		const expected = { onLoginPage: { path: '/login', loggedIn: null }, afterLogin: '/settings' };

		expect(result).toEqual(expected);
	});
});
