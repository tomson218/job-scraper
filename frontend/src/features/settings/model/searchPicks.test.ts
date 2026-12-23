import { describe, expect, it } from 'vitest';
import { roleTitles, unchosen } from '@/features/settings/model/searchPicks';
import type { CategoryNode } from '@/shared/common/categories';

const tree: CategoryNode[] = [
	{
		key: 'data',
		name: 'Data & BI',
		titles: ['Data Specialist'],
		subcategories: [{ key: 'data.analyst', name: 'Data Analyst', titles: ['Data Analyst', 'Analityk danych'] }],
	},
];

describe('search picks', () => {
	it('roleTitles: the titles of the chosen roles, each once, unknown keys left out', () => {
		const result = roleTitles(tree, ['data.analyst', 'data', 'data.analyst', 'nope']);
		const expected = ['Data Analyst', 'Analityk danych', 'Data Specialist'];

		expect(result).toEqual(expected);
	});

	it('unchosen: the dictionary skills not chosen yet', () => {
		const result = unchosen(['Python', 'React', 'SQL'], ['React']);
		const expected = ['Python', 'SQL'];

		expect(result).toEqual(expected);
	});
});
