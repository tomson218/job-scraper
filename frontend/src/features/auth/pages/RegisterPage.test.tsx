import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeUser } from '@/test/fixtures';
import { renderRoute, waitForOffers } from '@/test/render';
import { db } from '@/test/server';

async function fillRegister(
	user: ReturnType<typeof renderRoute>['user'],
	email: string,
	password: string,
	repeat = password,
) {
	await user.type(await screen.findByLabelText('E-mail'), email);
	await user.type(screen.getByLabelText('Password'), password);
	await user.type(screen.getByLabelText('Repeat password'), repeat);
	await user.click(screen.getByRole('button', { name: 'Create account' }));
}

/** read through a function – TypeScript would otherwise keep `db.user` narrowed to the null set above */
const loggedInEmail = () => db.user?.email;

describe('/register view', () => {
	it('creates the account, logs it in and opens the offers', async () => {
		db.user = null;
		const { user, location } = renderRoute('/register');

		await fillRegister(user, 'new@example.com', 'long enough');
		await waitForOffers();

		const result = { path: location(), loggedIn: loggedInEmail() };
		const expected = { path: '/offers/active', loggedIn: 'new@example.com' };

		expect(result).toEqual(expected);
	});

	it('does not send the form when the passwords differ', async () => {
		db.user = null;
		const { user } = renderRoute('/register');

		await fillRegister(user, 'new@example.com', 'long enough', 'long enougH');
		const alert = await screen.findByRole('alert');

		const result = { message: alert.textContent, accounts: Object.keys(db.accounts) };
		const expected = { message: 'The passwords do not match', accounts: [makeUser().email] };

		expect(result).toEqual(expected);
	});

	it('shows the server message when the e-mail is taken', async () => {
		db.user = null;
		const { user } = renderRoute('/register');

		await fillRegister(user, makeUser().email, 'long enough');
		const alert = await screen.findByRole('alert');

		const result = alert.textContent;
		const expected = 'an account with this e-mail already exists';

		expect(result).toBe(expected);
	});

	it('links to /login', async () => {
		db.user = null;
		const { user, location } = renderRoute('/register');

		await user.click(await screen.findByRole('link', { name: 'Log in' }));
		await screen.findByRole('heading', { name: 'Log in' });

		const result = location();
		const expected = '/login';

		expect(result).toBe(expected);
	});
});
