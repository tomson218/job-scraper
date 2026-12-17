import { describe, expect, it } from 'vitest';
import { sectionNames } from '@/features/sections/lib/sectionName';

describe('sectionNames', () => {
	it('maps section ids to names', () => {
		const sections = [
			{ id: 1, name: 'To ask about', created_at: '', count: 2 },
			{ id: 4, name: 'Remote', created_at: '', count: 0 },
		];

		const result = sectionNames(sections);
		const expected = { 1: 'To ask about', 4: 'Remote' };

		expect(result).toEqual(expected);
	});
});
