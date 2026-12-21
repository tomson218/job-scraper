import { describe, expect, it } from 'vitest';
import { readCallback, withoutCallback } from '@/features/google/lib/callbackResult';

describe('readCallback', () => {
	it('reads a connected account', () => {
		const result = readCallback(new URLSearchParams('google=connected&email=me%40gmail.com'));
		const expected = { kind: 'connected', email: 'me@gmail.com' };

		expect(result).toEqual(expected);
	});

	it('reads a failure with its reason', () => {
		const result = readCallback(new URLSearchParams('google=error&message=Google%3A+access_denied'));
		const expected = { kind: 'error', message: 'Google: access_denied' };

		expect(result).toEqual(expected);
	});

	it('is empty without the callback parameters', () => {
		const result = readCallback(new URLSearchParams('tab=x'));

		expect(result).toBeNull();
	});
});

describe('withoutCallback', () => {
	it('drops only the callback parameters', () => {
		const result = withoutCallback(new URLSearchParams('google=connected&email=a&tab=x')).toString();
		const expected = 'tab=x';

		expect(result).toBe(expected);
	});
});
