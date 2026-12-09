import { describe, expect, it } from 'vitest';
import { countWithShare } from '@/features/applications/lib/share';

describe('countWithShare', () => {
	it('adds the rounded percentage, and none when there is nothing to divide by', () => {
		const result = [countWithShare(1, 3), countWithShare(0, 0)];
		const expected = ['1 (33%)', '0'];

		expect(result).toEqual(expected);
	});
});
