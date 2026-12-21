// The offer list filters: which tab an offer fits, normalizing, counting active filters, the skills minimum.
import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import {
	countActiveFilters,
	countActiveShortcuts,
	DEFAULT_FILTERS,
	fitsTab,
	minSkillsFor,
	normalize,
	toParams,
} from '@/features/offers/filters/model';
import type { Filters } from '@/features/offers/types/filters';

const f = (over: Partial<Filters> = {}): Filters => ({ ...DEFAULT_FILTERS, ...over });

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

	it('"Hide expired" does not apply on the Expired tab (it would empty it)', () => {
		const dead = makeOffer({ alive: 'dead', status: 'expired' });
		const expiredTab = f({ status: 'expired', hideDead: true });

		const result = { fits: fitsTab(dead, expiredTab), param: toParams(expiredTab).get('hide_dead') };
		const expected = { fits: true, param: null };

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

	it('leaves out the tab, the search box and the job categories (they are outside the panel)', () => {
		const result = countActiveFilters(f({ status: 'applied', q: 'python', categories: ['data'] }));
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

describe('countActiveShortcuts', () => {
	it('counts each chosen category and an open section', () => {
		const filters = { ...DEFAULT_FILTERS, categories: ['backend', 'qa'], section: 3 };

		const result = countActiveShortcuts(filters);

		const expected = 3;
		expect(result).toBe(expected);
	});
});
