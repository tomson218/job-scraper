import { describe, expect, it } from 'vitest';
import { toSkillGapParams } from '@/features/market/model/params';

describe('toSkillGapParams', () => {
	it('keeps only the set filters', () => {
		const result = toSkillGapParams({
			days: 30,
			keyword: '',
			categories: ['data', 'backend.python'],
			cv: 'data',
		}).toString();
		const expected = 'days=30&categories=data%2Cbackend.python&cv=data';

		expect(result).toBe(expected);
	});

	it('no filters -> no parameters', () => {
		const result = toSkillGapParams({ days: 0, keyword: '', categories: [], cv: '' }).toString();
		const expected = '';

		expect(result).toBe(expected);
	});
});
