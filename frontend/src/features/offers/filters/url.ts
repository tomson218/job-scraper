// List filters and page in the URL: /offers/:tab?q=python&sources=justjoin,pracuj&page=2
// The URL holds only non-default values – the address is short, and a reload / link keeps the view.
import { DEFAULT_FILTERS, minSkillsFor } from '@/features/offers/filters/model';
import type { ExpFilter, Filters, MaxLevel, Paging, ReviewedFilter, Sort } from '@/features/offers/types/filters';
import type { Tab } from '@/features/offers/types/status';

export const TABS: readonly Tab[] = [
	'fresh',
	'active',
	'remote',
	'starred',
	'interesting',
	'applied',
	'interview',
	'rejected',
	'hidden',
	'expired',
	'all',
];
const EXPS: readonly ExpFilter[] = ['', '1', '2', '3', '5', 'unknown'];
const REVIEWED: readonly ReviewedFilter[] = ['', '1', '0'];
const isReviewedFilter = (v: string | null): v is ReviewedFilter => REVIEWED.includes(v as ReviewedFilter);
export const PAGE_SIZES = [50, 100, 150, 300] as const;
export const DEFAULT_PAGING: Paging = { page: 1, size: 150 };
const SORTS: readonly Sort[] = ['newest', 'seen', 'fit', 'salary', 'company', 'distance'];

export const isTab = (v: string | undefined): v is Tab => !!v && (TABS as readonly string[]).includes(v);

const list = (v: string | null) => (v ? v.split(',').filter(Boolean) : []);
const int = (v: string | null, fallback: number) => {
	const n = Number.parseInt(v ?? '', 10);
	return Number.isFinite(n) ? n : fallback;
};

/** URL -> filters (unknown / invalid values -> defaults). */
export function filtersFromSearch(tab: Tab, sp: URLSearchParams): Filters {
	const d = DEFAULT_FILTERS;
	const maxLevel = int(sp.get('max_level'), d.maxLevel);
	const sort = sp.get('sort') as Sort | null;
	const reviewed = sp.get('reviewed');
	const skills = list(sp.get('skills'));
	return {
		status: tab,
		q: sp.get('q') ?? d.q,
		sources: list(sp.get('sources')),
		keyword: sp.get('keyword') || d.keyword,
		contracts: list(sp.get('contracts')),
		employment: list(sp.get('employment')),
		nob2b: sp.get('nob2b') === '1',
		voi: list(sp.get('voi')),
		voiRemote: sp.get('voi_remote') === '1',
		maxLevel: ([1, 2, 3].includes(maxLevel) ? maxLevel : d.maxLevel) as MaxLevel,
		levelUnknown: sp.get('level_unknown') !== '0',
		hideDead: sp.get('hide_dead') !== '0',
		cv: sp.get('cv') ?? d.cv,
		minFit: Math.max(0, int(sp.get('min_fit'), d.minFit)),
		remote: sp.get('remote') === '1',
		hybrid: sp.get('hybrid') === '1',
		noAbroad: sp.get('no_abroad') === '1',
		exp: EXPS.includes(sp.get('exp') as ExpFilter) ? (sp.get('exp') as ExpFilter) : d.exp,
		categories: list(sp.get('categories')),
		followup: sp.get('followup') === '1',
		maxKm: Math.max(0, int(sp.get('max_km'), d.maxKm)),
		maxMinutes: Math.max(0, int(sp.get('max_min'), d.maxMinutes)),
		english: list(sp.get('english')),
		hideApplied: sp.get('hide_applied') !== '0',
		reviewed: isReviewedFilter(reviewed) ? reviewed : d.reviewed,
		salary: sp.get('salary') === '1',
		days: Math.max(0, int(sp.get('days'), d.days)),
		sort: sort && SORTS.includes(sort) ? sort : d.sort,
		skills,
		minSkills: minSkillsFor(skills, int(sp.get('min_skills'), d.minSkills)),
		section: Math.max(0, int(sp.get('section'), d.section)),
	};
}

export function pagingFromSearch(sp: URLSearchParams): Paging {
	const size = int(sp.get('size'), DEFAULT_PAGING.size);
	return {
		page: Math.max(1, int(sp.get('page'), DEFAULT_PAGING.page)),
		size: (PAGE_SIZES as readonly number[]).includes(size) ? size : DEFAULT_PAGING.size,
	};
}

/** Filters + page -> URL parameters (without the tab – that one is in the path). */
export function searchFromFilters(f: Filters, paging: Paging = DEFAULT_PAGING): URLSearchParams {
	const d = DEFAULT_FILTERS;
	const sp = new URLSearchParams();
	const set = (key: string, value: string | number, isDefault: boolean) => {
		if (!isDefault) sp.set(key, String(value));
	};
	set('q', f.q, !f.q);
	set('sources', f.sources.join(','), !f.sources.length);
	set('keyword', f.keyword ?? '', !f.keyword);
	set('contracts', f.contracts.join(','), !f.contracts.length);
	set('employment', f.employment.join(','), !f.employment.length);
	set('nob2b', 1, !f.nob2b);
	set('voi', f.voi.join(','), !f.voi.length);
	set('voi_remote', 1, f.voiRemote === d.voiRemote);
	set('max_level', f.maxLevel, f.maxLevel === d.maxLevel);
	set('level_unknown', 0, f.levelUnknown === d.levelUnknown);
	set('hide_dead', 0, f.hideDead === d.hideDead);
	set('cv', f.cv, !f.cv);
	set('min_fit', f.minFit, !f.minFit);
	set('remote', 1, !f.remote);
	set('hybrid', 1, !f.hybrid);
	set('no_abroad', 1, !f.noAbroad);
	set('exp', f.exp, !f.exp);
	set('categories', f.categories.join(','), !f.categories.length);
	set('followup', 1, !f.followup);
	set('hide_applied', 0, f.hideApplied === d.hideApplied);
	set('max_km', f.maxKm, !f.maxKm);
	set('max_min', f.maxMinutes, !f.maxMinutes);
	set('english', f.english.join(','), !f.english.length);
	set('reviewed', f.reviewed, !f.reviewed);
	set('salary', 1, !f.salary);
	set('days', f.days, !f.days);
	set('sort', f.sort, f.sort === d.sort);
	set('skills', f.skills.join(','), !f.skills.length);
	set('min_skills', f.minSkills, !f.skills.length || f.minSkills === d.minSkills);
	set('section', f.section, !f.section);
	set('page', paging.page, paging.page === DEFAULT_PAGING.page);
	set('size', paging.size, paging.size === DEFAULT_PAGING.size);
	return sp;
}

/** Path of the list view, e.g. "/offers/active?q=python&page=2". */
export function offersPath(f: Filters, paging?: Paging): string {
	const qs = searchFromFilters(f, paging).toString();
	return `/offers/${f.status}${qs ? `?${qs}` : ''}`;
}
