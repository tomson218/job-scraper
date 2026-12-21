// The offer list filters turned into the API query parameters (toParams).
import { describe, expect, it } from 'vitest';
import { DEFAULT_FILTERS, toParams } from '@/features/offers/filters/model';
import type { Filters } from '@/features/offers/types/filters';

const f = (over: Partial<Filters> = {}): Filters => ({ ...DEFAULT_FILTERS, ...over });

describe('toParams', () => {
	it('default filters -> only status, hiding dead offers and sorting', () => {
		const result = Object.fromEntries(toParams(f()));
		const expected = { status: 'active', hide_dead: '1', sort: 'newest' };

		expect(result).toEqual(expected);
	});

	it('maps every filter to a backend parameter', () => {
		const filters = f({
			status: 'applied',
			q: 'python',
			sources: ['justjoin', 'pracuj'],
			keyword: 'SQL',
			contracts: ['uop'],
			employment: ['full', 'none'],
			maxMinutes: 45,
			english: ['b', 'c'],
			nob2b: true,
			voi: ['lodzkie', 'slaskie'],
			voiRemote: true,
			maxLevel: 2,
			levelUnknown: false,
			hideDead: false,
			cv: 'best',
			minFit: 55,
			remote: true,
			salary: true,
			days: 7,
			reviewed: '1',
			sort: 'fit',
			skills: ['Python', 'SQL', 'Docker'],
			minSkills: 2,
			section: 4,
		});

		const result = Object.fromEntries(toParams(filters));
		const expected = {
			status: 'applied',
			q: 'python',
			sources: 'justjoin,pracuj',
			keyword: 'SQL',
			contracts: 'uop',
			employment: 'full,none',
			max_min: '45',
			english: 'b,c',
			nob2b: '1',
			voi: 'lodzkie,slaskie',
			voi_remote: '1',
			max_level: '2',
			level_unknown: '0',
			cv: 'best',
			min_fit: '55',
			remote: '1',
			salary: '1',
			days: '7',
			reviewed: '1',
			sort: 'fit',
			skills: 'Python,SQL,Docker',
			min_skills: '2',
			section: '4',
		};

		expect(result).toEqual(expected);
	});

	it('sends voi_remote only with a voivodeship selected and min_fit only with a CV', () => {
		const p = toParams(f({ voiRemote: true, minFit: 70 }));

		const result = { voiRemote: p.has('voi_remote'), minFit: p.has('min_fit') };
		const expected = { voiRemote: false, minFit: false };

		expect(result).toEqual(expected);
	});

	it('sends min_skills only with skills chosen', () => {
		const result = toParams(f({ minSkills: 3 })).has('min_skills');
		const expected = false;

		expect(result).toBe(expected);
	});

	it('replaces sorting by fit without a CV with newest', () => {
		const result = toParams(f({ sort: 'fit', cv: '' })).get('sort');
		const expected = 'newest';

		expect(result).toBe(expected);
	});

	it('appends extra parameters (paging)', () => {
		const p = toParams(f(), { limit: 150, offset: 300 });

		const result = { limit: p.get('limit'), offset: p.get('offset') };
		const expected = { limit: '150', offset: '300' };

		expect(result).toEqual(expected);
	});
});
