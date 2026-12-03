import { describe, expect, it } from 'vitest';
import { countOf } from '@/shared/common/countOf';

describe('countOf', () => {
	it.each([
		[0, 'offer', '0 offers'],
		[1, 'offer', '1 offer'],
		[2, 'offer', '2 offers'],
		[1, 'new offer', '1 new offer'],
		[21, 'change', '21 changes'],
	] as const)('%i %s -> %s', (n, noun, expected) => {
		const result = countOf(n, noun);

		expect(result).toBe(expected);
	});

	it('uses the given plural for irregular nouns', () => {
		const result = countOf(2, 'person', 'people');
		const expected = '2 people';

		expect(result).toBe(expected);
	});
});
