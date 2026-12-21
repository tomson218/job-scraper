// Offer list filter model: default values, URL parameters for the API, tab membership.
import type { Filters } from '@/features/offers/types/filters';
import type { Offer } from '@/features/offers/types/offer';
import type { PageWindow } from '@/features/offers/types/requests';

export const DEFAULT_FILTERS: Filters = {
	status: 'active',
	q: '',
	sources: [],
	keyword: null,
	contracts: [],
	employment: [],
	nob2b: false,
	voi: [],
	voiRemote: false,
	maxLevel: 3,
	levelUnknown: true,
	hideDead: true,
	cv: '',
	minFit: 0,
	remote: false,
	hybrid: false,
	noAbroad: false,
	exp: '',
	categories: [],
	followup: false,
	maxKm: 0,
	maxMinutes: 0,
	english: [],
	hideApplied: true,
	reviewed: '',
	salary: false,
	days: 0,
	sort: 'newest',
	skills: [],
	minSkills: 1,
	section: 0,
};

/** "At least N of the skills": 1 up to the number of chosen skills (1 when none are chosen). */
export function minSkillsFor(skills: string[], minSkills: number): number {
	return Math.max(1, Math.min(minSkills, skills.length));
}

/** Sorting by fit needs a chosen CV and vice versa – keep the two consistent. */
export function normalize(next: Filters, prev: Filters): Filters {
	if (next.cv !== prev.cv) {
		if (next.cv && next.sort === 'newest') next.sort = 'fit';
		if (!next.cv && next.sort === 'fit') next.sort = 'newest';
	} else if (next.sort !== prev.sort && next.sort === 'fit' && !next.cv) {
		next.cv = 'best';
	}
	next.minSkills = minSkillsFor(next.skills, next.minSkills);
	return next;
}

/** Filters shown outside the filter panel: the tab, the search box, the job categories and the section. */
const OUTSIDE_PANEL: (keyof Filters)[] = ['status', 'q', 'categories', 'section'];
const isPanelFilter = (key: keyof Filters) => !OUTSIDE_PANEL.includes(key);
const isChanged = (f: Filters, key: keyof Filters) => JSON.stringify(f[key]) !== JSON.stringify(DEFAULT_FILTERS[key]);

/** How many filters of the filter panel differ from the defaults (the badge on the mobile "Filters" button). */
export function countActiveFilters(f: Filters): number {
	const keys = Object.keys(DEFAULT_FILTERS) as (keyof Filters)[];
	return keys.filter(isPanelFilter).filter(key => isChanged(f, key)).length;
}

/** How many shortcuts above the filters narrow the list: each chosen category and an open section. */
export function countActiveShortcuts(f: Filters): number {
	const sectionCount = f.section ? 1 : 0;
	return f.categories.length + sectionCount;
}

/** "Hide expired" – except on the "Expired" tab, which lists exactly those offers. */
export const hidesDead = (f: Filters) => f.hideDead && f.status !== 'expired';

/** Query parameters of GET /api/offers and /api/export.xlsx. */
export function toParams(f: Filters, extra: Partial<PageWindow> = {}): URLSearchParams {
	const p = new URLSearchParams();
	p.set('status', f.status);
	if (f.q) p.set('q', f.q);
	if (f.sources.length) p.set('sources', f.sources.join(','));
	if (f.keyword) p.set('keyword', f.keyword);
	if (f.contracts.length) p.set('contracts', f.contracts.join(','));
	if (f.employment.length) p.set('employment', f.employment.join(','));
	if (f.nob2b) p.set('nob2b', '1');
	if (f.voi.length) {
		p.set('voi', f.voi.join(','));
		if (f.voiRemote) p.set('voi_remote', '1');
	}
	if (f.maxLevel < 3) p.set('max_level', String(f.maxLevel));
	if (!f.levelUnknown) p.set('level_unknown', '0');
	if (hidesDead(f)) p.set('hide_dead', '1');
	if (f.cv) p.set('cv', f.cv);
	if (f.cv && f.minFit) p.set('min_fit', String(f.minFit));
	if (f.remote) p.set('remote', '1');
	if (f.hybrid) p.set('hybrid', '1');
	if (f.noAbroad) p.set('no_abroad', '1');
	if (f.exp) p.set('exp', f.exp);
	if (f.categories.length) p.set('categories', f.categories.join(','));
	if (f.maxKm) p.set('max_km', String(f.maxKm));
	if (f.maxMinutes) p.set('max_min', String(f.maxMinutes));
	if (f.english.length) p.set('english', f.english.join(','));
	if (f.reviewed) p.set('reviewed', f.reviewed);
	if (f.hideApplied && f.status === 'remote') p.set('hide_applied', '1');
	if (f.followup && f.status === 'applied') p.set('followup', '1');
	if (f.salary) p.set('salary', '1');
	if (f.days) p.set('days', String(f.days));
	if (f.skills.length) {
		p.set('skills', f.skills.join(','));
		p.set('min_skills', String(f.minSkills));
	}
	if (f.section) p.set('section', String(f.section));
	p.set('sort', f.sort === 'fit' && !f.cv ? 'newest' : f.sort);
	for (const [k, v] of Object.entries(extra)) p.set(k, String(v));
	return p;
}

/** Statuses that leave the "To review" and "Remote" tabs. */
const CLOSED: readonly Offer['status'][] = ['rejected', 'hidden', 'expired'];

/** Whether the offer (after a status change) still belongs to the current tab. */
export function fitsTab(o: Offer, f: Filters): boolean {
	if (hidesDead(f) && o.alive === 'dead') return false;
	switch (f.status) {
		case 'all':
			return true;
		case 'active':
			return !CLOSED.includes(o.status);
		case 'remote':
			// "Hide applied" (on by default) leaves out the offers already applied to
			if (f.hideApplied && ['applied', 'interview'].includes(o.status)) return false;
			return !CLOSED.includes(o.status) && !!o.remote && !o.abroad;
		case 'fresh':
			return o.status === 'new';
		case 'starred':
			return !!o.starred;
		default:
			return o.status === f.status;
	}
}
