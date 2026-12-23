import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeUser, TEST_PASSWORD } from '@/test/fixtures';
import { renderRoute, waitForOffers } from '@/test/render';
import { db } from '@/test/mockDb';

async function fillLogin(user: ReturnType<typeof renderRoute>['user'], email: string, password: string) {
	await user.type(await screen.findByLabelText('E-mail'), email);
	await user.type(screen.getByLabelText('Password'), password);
	await user.click(screen.getByRole('button', { name: 'Log in' }));
}

describe('/login view', () => {
	it('a guest opening the panel is sent to /login', async () => {
		db.user = null;
		const { location } = renderRoute('/offers/applied?page=2');
		await screen.findByRole('heading', { name: 'Log in' });

		const result = location();
		const expected = '/login';

		expect(result).toBe(expected);
	});

	it('after logging in the user is back on the page they wanted', async () => {
		db.user = null;
		const { user, location } = renderRoute('/offers/active?q=sql');

		await fillLogin(user, makeUser().email, TEST_PASSWORD);
		await waitForOffers();

		const result = location();
		const expected = '/offers/active?q=sql';

		expect(result).toBe(expected);
	});

	it('shows the server message for a wrong password and stays on /login', async () => {
		db.user = null;
		const { user, location } = renderRoute('/login');

		await fillLogin(user, makeUser().email, 'not my password');
		const alert = await screen.findByRole('alert');

		const result = { message: alert.textContent, path: location() };
		const expected = { message: 'wrong e-mail or password', path: '/login' };

		expect(result).toEqual(expected);
	});

	it('a logged-in user opening /login goes to the offers', async () => {
		const { location } = renderRoute('/login');
		await waitForOffers();

		const result = location();
		const expected = '/offers/active';

		expect(result).toBe(expected);
	});

	it('"Log out" in the header returns to /login', async () => {
		const { user, location } = renderRoute('/offers/active');
		await waitForOffers();

		// the header button (the second one lives in the phone menu)
		await user.click(screen.getAllByRole('button', { name: 'Log out' })[0]);
		await screen.findByRole('heading', { name: 'Log in' });

		const result = { path: location(), loggedIn: db.user };
		const expected = { path: '/login', loggedIn: null };

		expect(result).toEqual(expected);
	});
});
