import { describe, expect, it } from 'vitest';
import { isAdmin } from '@/features/auth/model/role';
import { makeUser } from '@/test/fixtures';

describe('isAdmin – who may change the shared offers', () => {
	it('is true only for an admin account', () => {
		const result = [isAdmin(makeUser({ role: 'admin' })), isAdmin(makeUser({ role: 'user' }))];
		const expected = [true, false];

		expect(result).toEqual(expected);
	});

	it('is false while nobody is logged in', () => {
		const result = [isAdmin(null), isAdmin(undefined)];
		const expected = [false, false];

		expect(result).toEqual(expected);
	});
});
