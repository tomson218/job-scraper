import { describe, expect, it } from 'vitest';
import { registrationError } from '@/features/auth/model/validation';

const values = (password: string, repeatPassword = password) => ({ email: 'me@example.com', password, repeatPassword });

describe('registrationError – register form checks', () => {
	it('accepts a long enough password typed twice the same', () => {
		const result = registrationError(values('long enough'));
		const expected = null;

		expect(result).toBe(expected);
	});

	it('rejects a password shorter than 8 characters', () => {
		const result = registrationError(values('short'));
		const expected = 'The password must have at least 8 characters';

		expect(result).toBe(expected);
	});

	it('rejects a repeated password that differs', () => {
		const result = registrationError(values('long enough', 'long enougH'));
		const expected = 'The passwords do not match';

		expect(result).toBe(expected);
	});
});
