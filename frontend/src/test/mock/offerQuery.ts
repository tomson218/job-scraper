// The offer list filters of the backend mock (simplified, like scraper/storage/db_filters.py).
import type { Offer } from '@/features/offers/types/offer';
import { db } from '@/test/mockDb';

const SKILLS = ['Python', 'SQL', 'Power BI', 'Docker', 'React', 'TypeScript'];
/** Skill recognition in text (like scraper/skills.py, only a small dictionary). */
export const extractSkills = (text: string) => SKILLS.filter(s => text.toLowerCase().includes(s.toLowerCase()));

/** Whether the offer belongs to the tab (like the status filter in the backend). */
function matchesTab(o: Offer, tab: string): boolean {
	if (tab === 'all') return true;
	if (tab === 'active') return !isClosed(o);
	if (tab === 'fresh') return o.status === 'new' && (!db.lastSeenAt || o.first_seen > db.lastSeenAt);
	if (tab === 'starred') return !!o.starred;
	if (tab === 'remote') return isRemoteFromPoland(o) && !isClosed(o);
	return o.status === tab;
}

/** A comma-separated list parameter, e.g. sources=a,b -> ['a', 'b'] (missing = []). */
const listParam = (sp: URLSearchParams, name: string) => (sp.get(name) ?? '').split(',').filter(Boolean);

export function matching(sp: URLSearchParams): Offer[] {
	const status = sp.get('status') ?? 'active';
	const searchText = (sp.get('q') ?? '').toLowerCase();
	const sources = listParam(sp, 'sources');
	return db.offers.filter(
		o =>
			matchesTab(o, status) &&
			(!searchText || `${o.title} ${o.company}`.toLowerCase().includes(searchText)) &&
			(!sources.length || sources.includes(o.source)) &&
			(sp.get('remote') !== '1' || !!o.remote) &&
			(sp.get('salary') !== '1' || !!o.salary_month_min) &&
			matchesCategories(o, listParam(sp, 'categories')) &&
			matchesEmployment(o, listParam(sp, 'employment')) &&
			matchesEnglish(o, listParam(sp, 'english')) &&
			isWithinKm(o, Number(sp.get('max_km') ?? 0)) &&
			(sp.get('followup') !== '1' || o.followup_due != null) &&
			(sp.get('hide_applied') !== '1' || !isAppliedTo(o)) &&
			matchesReviewed(o, sp.get('reviewed')) &&
			matchesSection(o, Number(sp.get('section') ?? 0)) &&
			hasEnoughSkills(o, chosenSkills(sp), Number(sp.get('min_skills') ?? 1)),
	);
}

/** section=<id>: only the offers of that section (an unknown id matches nothing); 0 = any. */
const matchesSection = (o: Offer, section: number) => !section || (db.sectionItems[section] ?? []).includes(o.uid);
export const chosenSkills = (sp: URLSearchParams) => listParam(sp, 'skills');
/** The offer's skills: its tags plus the ones recognised in the title (like fit.offer_skills). */
const offerSkills = (o: Offer) => [...(o.tags ?? '').split(', ').filter(Boolean), ...extractSkills(o.title)];
const skillHits = (o: Offer, chosen: string[]) =>
	chosen.filter(s => offerSkills(o).some(have => have.toLowerCase() === s.toLowerCase()));
/** skills=a,b,c&min_skills=2: at least 2 of them (capped at the number of skills, like skill_filter.needed). */
const hasEnoughSkills = (o: Offer, chosen: string[], minSkills: number) =>
	!chosen.length || skillHits(o, chosen).length >= Math.max(1, Math.min(minSkills, chosen.length));

/** The offer as GET /offers returns it: with the ids of its sections and, with the skills filter, the hits. */
export const withSectionsAndHits = (o: Offer, chosen: string[]): Offer => ({
	...o,
	sections: db.sections.filter(s => (db.sectionItems[s.id] ?? []).includes(o.uid)).map(s => s.id),
	skill_hits: chosen.length ? skillHits(o, chosen) : null,
});

/** Like the backend: max_km=0 means any distance; offers without a route never pass a distance filter. */
const isWithinKm = (o: Offer, maxKm: number) => !maxKm || (o.travel_km != null && o.travel_km <= maxKm);
const byDistance = (a: Offer, b: Offer) => (a.travel_km ?? Infinity) - (b.travel_km ?? Infinity);
export const sorted = (rows: Offer[], sort: string | null) => (sort === 'distance' ? rows.toSorted(byDistance) : rows);

const isClosed = (o: Offer) => ['rejected', 'hidden', 'expired'].includes(o.status);
/** hide_applied=1 leaves out offers already applied to (like APPLIED_SQL in the backend). */
const isAppliedTo = (o: Offer) => ['applied', 'interview'].includes(o.status);
/** Like REVIEWED_NOTES in the backend: the English preset or the older Polish one. */
const isReviewed = (o: Offer) => /reviewed|przejrzan/i.test(o.note ?? '');
/** reviewed=1: the note says "Reviewed" (or "Przejrzane"), reviewed=0: it does not, otherwise any. */
function matchesReviewed(o: Offer, reviewed: string | null): boolean {
	if (reviewed === '1') return isReviewed(o);
	if (reviewed === '0') return !isReviewed(o);
	return true;
}
const isRemoteFromPoland = (o: Offer) => !!o.remote && !o.abroad;
/** categories=a,b.c: the offer's category or subcategory is one of them (no category = "other", like the backend). */
function matchesCategories(o: Offer, chosen: string[]): boolean {
	if (!chosen.length) return true;
	return chosen.includes(o.category ?? 'other') || chosen.includes(o.subcategory ?? '');
}

/** Working time: any of the asked types; "none" = the offer states none. */
function matchesEmployment(o: Offer, asked: string[]): boolean {
	if (!asked.length) return true;
	return asked.some(e => (e === 'none' ? o.employment.length === 0 : o.employment.includes(e)));
}

/** Required English: any of the asked levels; "none" = not stated or the page not read yet. */
function matchesEnglish(o: Offer, asked: string[]): boolean {
	if (!asked.length) return true;
	return asked.some(e => (e === 'none' ? !o.english : o.english === e));
}
