import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import {
	countActiveFilters,
	DEFAULT_FILTERS,
	fitsTab,
	minSkillsFor,
	normalize,
	toParams,
} from '@/features/offers/filters/model';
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

describe('fitsTab', () => {
	it.each([
		['all', { status: 'rejected' as const }, true],
		['active', { status: 'interesting' as const }, true],
		['active', { status: 'hidden' as const }, false],
		['fresh', { status: 'new' as const }, true],
		['fresh', { status: 'applied' as const }, false],
		['starred', { starred: 1 }, true],
		['starred', { starred: 0 }, false],
		['applied', { status: 'applied' as const }, true],
		['applied', { status: 'new' as const }, false],
		['remote', { status: 'interesting' as const, remote: 1 }, true],
		['remote', { status: 'applied' as const, remote: 1 }, false],
		['remote', { status: 'interview' as const, remote: 1 }, false],
	] as const)('tab %s, offer %o -> %s', (status, over, expected) => {
		const result = fitsTab(makeOffer(over), f({ status, hideDead: false }));

		expect(result).toBe(expected);
	});

	it('applied offers leave the remote tab only with hideApplied', () => {
		const applied = makeOffer({ status: 'applied', remote: 1 });

		const result = {
			hidden: fitsTab(applied, f({ status: 'remote', hideDead: false, hideApplied: true })),
			shown: fitsTab(applied, f({ status: 'remote', hideDead: false, hideApplied: false })),
		};
		const expected = { hidden: false, shown: true };

		expect(result).toEqual(expected);
	});

	it.each([
		['remote', true, '1'],
		['remote', false, null],
		['active', true, null],
	] as const)('tab %s, hideApplied %s -> hide_applied=%s', (status, hideApplied, expected) => {
		const result = toParams(f({ status, hideApplied })).get('hide_applied');

		expect(result).toBe(expected);
	});

	it('dead offers disappear with hideDead', () => {
		const dead = makeOffer({ alive: 'dead' });

		const result = {
			hideDead: fitsTab(dead, f({ status: 'all', hideDead: true })),
			showDead: fitsTab(dead, f({ status: 'all', hideDead: false })),
		};
		const expected = { hideDead: false, showDead: true };

		expect(result).toEqual(expected);
	});
});

describe('normalize (keeps CV and sorting consistent)', () => {
	it('choosing a CV switches sorting from newest to fit', () => {
		const prev = f();

		const result = normalize({ ...prev, cv: 'best' }, prev).sort;
		const expected = 'fit';

		expect(result).toBe(expected);
	});

	it('turning the CV off switches back from sorting by fit', () => {
		const prev = f({ cv: 'best', sort: 'fit' });

		const result = normalize({ ...prev, cv: '' }, prev).sort;
		const expected = 'newest';

		expect(result).toBe(expected);
	});

	it('sorting by fit without a CV turns on the best profile', () => {
		const prev = f();

		const result = normalize({ ...prev, sort: 'fit' }, prev).cv;
		const expected = 'best';

		expect(result).toBe(expected);
	});

	it('leaves any other sorting alone when a CV is chosen', () => {
		const prev = f({ sort: 'salary' });

		const result = normalize({ ...prev, cv: 'cv1' }, prev).sort;
		const expected = 'salary';

		expect(result).toBe(expected);
	});
});

describe('countActiveFilters', () => {
	it('default filters -> 0', () => {
		const result = countActiveFilters(f());
		const expected = 0;

		expect(result).toBe(expected);
	});

	it('counts every changed panel filter once, whatever its type', () => {
		const result = countActiveFilters(
			f({ sources: ['justjoin', 'pracuj'], remote: true, maxKm: 40, keyword: 'SQL' }),
		);
		const expected = 4;

		expect(result).toBe(expected);
	});

	it('leaves out the tab, the search box and the job group (they are outside the panel)', () => {
		const result = countActiveFilters(f({ status: 'applied', q: 'python', group: 'Data / BI' }));
		const expected = 0;

		expect(result).toBe(expected);
	});
});

describe('minSkillsFor', () => {
	it.each([
		{ skills: ['a', 'b', 'c'], minSkills: 2, expected: 2 },
		{ skills: ['a', 'b'], minSkills: 5, expected: 2 },
		{ skills: ['a'], minSkills: 0, expected: 1 },
		{ skills: [], minSkills: 3, expected: 1 },
	])('$minSkills of $skills.length skills -> $expected', ({ skills, minSkills, expected }) => {
		const result = minSkillsFor(skills, minSkills);

		expect(result).toBe(expected);
	});

	it('removing skills lowers "at least" so it stays reachable', () => {
		const prev = f({ skills: ['a', 'b', 'c'], minSkills: 3 });

		const result = normalize({ ...prev, skills: ['a'] }, prev).minSkills;
		const expected = 1;

		expect(result).toBe(expected);
	});

	it('the section is not counted as a panel filter (it has its own bar)', () => {
		const result = countActiveFilters(f({ section: 3 }));
		const expected = 0;

		expect(result).toBe(expected);
	});
});
