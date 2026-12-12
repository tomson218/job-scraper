import { describe, expect, it } from 'vitest';
import { afterLoginPath, HOME_PATH } from '@/features/auth/model/redirect';

describe('afterLoginPath – where to go after logging in', () => {
	it('returns to the page the guest wanted, with its query', () => {
		const result = afterLoginPath({ from: { pathname: '/offers/applied', search: '?page=2' } });
		const expected = '/offers/applied?page=2';

		expect(result).toBe(expected);
	});

	it('goes to the offer list without a remembered page', () => {
		const result = [afterLoginPath(null), afterLoginPath({}), afterLoginPath({ from: 'x' })];
		const expected = [HOME_PATH, HOME_PATH, HOME_PATH];

		expect(result).toEqual(expected);
	});

	it('never goes back to the login or register page', () => {
		const result = afterLoginPath({ from: { pathname: '/register' } });
		const expected = HOME_PATH;

		expect(result).toBe(expected);
	});
});
