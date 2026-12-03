import { describe, expect, it } from 'vitest';
import { scoreTone } from '@/features/offers/common/scoreTone';

describe('scoreTone', () => {
	it.each([
		[100, 'hi'],
		[70, 'hi'],
		[69, 'mid'],
		[45, 'mid'],
		[44, 'lo'],
	])('score %i -> %s', (score, expected) => {
		const result = scoreTone(score);

		expect(result).toBe(expected);
	});
});
