import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute, waitForOffers } from '@/test/render';
import { db } from '@/test/server';

/** every panel address from app/routes.tsx, plus an unknown one (the 404 page is protected too) */
const PROTECTED_PATHS = [
	'/',
	'/offers',
	'/offers/active',
	'/offers/applied?page=2',
	'/cv',
	'/requirements',
	'/market',
	'/statistics',
	'/settings',
	'/no-such-page',
];
const PUBLIC_PAGES = [
	{ path: '/login', heading: 'Log in' },
	{ path: '/register', heading: 'Create an account' },
];

describe('ProtectedRoute – every route except /login and /register needs a logged-in user', () => {
	it.each(PROTECTED_PATHS)('a guest opening %s is sent to /login', async path => {
		db.user = null;
		const { location } = renderRoute(path);
		await screen.findByRole('heading', { name: 'Log in' });

		const result = location();
		const expected = '/login';

		expect(result).toBe(expected);
	});

	it.each(PUBLIC_PAGES)('a guest can open $path', async ({ path, heading }) => {
		db.user = null;
		const { location } = renderRoute(path);
		await screen.findByRole('heading', { name: heading });

		const result = location();
		const expected = path;

		expect(result).toBe(expected);
	});

	it('a logged-in user sees the protected page itself', async () => {
		const { location } = renderRoute('/offers/applied?page=2');
		await waitForOffers('Job offers');

		const result = location();
		const expected = '/offers/applied?page=2';

		expect(result).toBe(expected);
	});

	it('shows a loading state, not the page, until the server says who is logged in', async () => {
		renderRoute('/settings');

		const result = { loading: screen.getByRole('status').textContent, settings: screen.queryByText('Settings') };
		const expected = { loading: ' loading…', settings: null };

		expect(result).toEqual(expected);
	});
});
