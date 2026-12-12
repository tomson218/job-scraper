import { describe, expect, it } from 'vitest';
import { toSkillGapParams } from '@/features/market/model/params';

describe('toSkillGapParams', () => {
	it('keeps only the set filters', () => {
		const result = toSkillGapParams({ days: 30, keyword: '', group: 'Data', cv: 'data' }).toString();
		const expected = 'days=30&group=Data&cv=data';

		expect(result).toBe(expected);
	});

	it('no filters -> no parameters', () => {
		const result = toSkillGapParams({ days: 0, keyword: '', group: '', cv: '' }).toString();
		const expected = '';

		expect(result).toBe(expected);
	});
});
