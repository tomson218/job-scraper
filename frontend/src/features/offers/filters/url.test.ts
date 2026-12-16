import { describe, expect, it } from 'vitest';
import { DEFAULT_FILTERS } from '@/features/offers/filters/model';
import {
	DEFAULT_PAGING,
	filtersFromSearch,
	offersPath,
	pagingFromSearch,
	searchFromFilters,
} from '@/features/offers/filters/url';
import type { Filters } from '@/features/offers/types/filters';

const sp = (s: string) => new URLSearchParams(s);

describe('filters in the URL', () => {
	it('default filters and page 1 -> empty query string (short address)', () => {
		const result = { search: searchFromFilters(DEFAULT_FILTERS).toString(), path: offersPath(DEFAULT_FILTERS) };
		const expected = { search: '', path: '/offers/active' };

		expect(result).toEqual(expected);
	});

	it('URL -> filters -> URL gives the same thing (a page reload loses nothing)', () => {
		const filters: Filters = {
			...DEFAULT_FILTERS,
			status: 'applied',
			q: 'python',
			sources: ['justjoin', 'pracuj'],
			keyword: 'SQL',
			contracts: ['uop'],
			employment: ['part'],
			maxMinutes: 30,
			english: ['b'],
			nob2b: true,
			voi: ['lodzkie'],
			voiRemote: false,
			maxLevel: 2,
			levelUnknown: false,
			hideDead: false,
			cv: 'best',
			minFit: 55,
			remote: true,
			salary: true,
			days: 7,
			reviewed: '0',
			hideApplied: false,
			sort: 'fit',
			skills: ['Python', 'SQL', 'Docker'],
			minSkills: 2,
			section: 5,
		};
		const paging = { page: 3, size: 50 };
		const url = searchFromFilters(filters, paging);

		const result = {
			filters: filtersFromSearch('applied', url),
			paging: pagingFromSearch(url),
			path: offersPath(filters, paging),
		};
		const expected = { filters, paging, path: `/offers/applied?${url}` };

		expect(result).toEqual(expected);
	});

	it('an unknown reviewed value falls back to any note', () => {
		const result = filtersFromSearch('active', sp('reviewed=maybe')).reviewed;
		const expected = '';

		expect(result).toBe(expected);
	});

	it('readable parameters: comma-separated lists, default values omitted', () => {
		const result = searchFromFilters(
			{ ...DEFAULT_FILTERS, sources: ['olx', 'linkedin'], hideDead: false },
			{ page: 2, size: 150 },
		).toString();
		const expected = 'sources=olx%2Clinkedin&hide_dead=0&page=2';

		expect(result).toBe(expected);
	});

	it('"at least" above the number of skills is lowered to all of them', () => {
		const result = filtersFromSearch('active', sp('skills=Python,SQL&min_skills=9')).minSkills;
		const expected = 2;

		expect(result).toBe(expected);
	});

	it('invalid values from a hand-typed address -> defaults', () => {
		const result = {
			filters: filtersFromSearch('active', sp('max_level=9&sort=hack&days=-3&min_fit=abc')),
			zeroPage: pagingFromSearch(sp('page=0&size=7')),
			negativePage: pagingFromSearch(sp('page=-2&size=300')),
		};
		const expected = {
			filters: expect.objectContaining({ maxLevel: 3, sort: 'newest', days: 0, minFit: 0 }),
			zeroPage: DEFAULT_PAGING,
			negativePage: { page: 1, size: 300 },
		};

		expect(result).toEqual(expected);
	});
});
