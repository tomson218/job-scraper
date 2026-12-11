import { afterEach, describe, expect, it } from 'vitest';
import { readCookie } from '@/shared/lib/http/cookies';

const clearCookie = (name: string) => (document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`);

describe('readCookie – readable (non-HttpOnly) cookies', () => {
	afterEach(() => ['csrf_access_token', 'other'].forEach(clearCookie));

	it('returns the value of the named cookie', () => {
		document.cookie = 'other=1; path=/';
		document.cookie = 'csrf_access_token=a%3Db; path=/';

		const result = readCookie('csrf_access_token');
		const expected = 'a=b';

		expect(result).toBe(expected);
	});

	it('returns an empty string when the cookie is missing', () => {
		const result = readCookie('csrf_access_token');
		const expected = '';

		expect(result).toBe(expected);
	});
});
