// Offer list filters – state kept in the URL (/offers/:tab?q=...&page=2), see filters/url.ts.
import type { CvProfile } from '@/features/cv/types/cvProfile';
import type { Tab } from '@/features/offers/types/status';

export type ExpFilter = '' | '1' | '2' | '3' | '5' | 'unknown';

/** The "Reviewed" note: "" = any, "1" = the note says "Reviewed", "0" = it does not. */
export type ReviewedFilter = '' | '1' | '0';

export type Sort = 'newest' | 'seen' | 'fit' | 'salary' | 'company' | 'distance';

/** The "Poziom do" (level up to) slider: 1 = junior/internship, 2 = mid, 3 = all. */
export type MaxLevel = 1 | 2 | 3;

export interface Filters {
	status: Tab;
	q: string;
	sources: string[];
	keyword: string | null;
	contracts: string[];
	/** employment types (working time): full / part / temp / none (not stated) */
	employment: string[];
	nob2b: boolean;
	voi: string[];
	voiRemote: boolean;
	maxLevel: MaxLevel;
	levelUnknown: boolean;
	hideDead: boolean;
	/** "" = no fit, "best" = the best profile, or a CV profile id */
	cv: '' | 'best' | CvProfile['id'];
	minFit: number;
	remote: boolean;
	/** hybrid work (with `remote`: remote OR hybrid) */
	hybrid: boolean;
	/** hide offers located only abroad */
	noAbroad: boolean;
	/** required experience: "" = any, "1"/"2"/"3"/"5" = at most that many years, "unknown" = not given */
	exp: ExpFilter;
	/** chosen job categories / subcategories (keys) – [] = all */
	categories: string[];
	/** only "Aplikowałem" (applied) offers waiting for a follow-up */
	followup: boolean;
	/** driving distance from home at most this many km (0 = any) */
	maxKm: number;
	/** driving time from home at most N minutes, 0 = any */
	maxMinutes: number;
	/** required English: a (A1–A2) / b (B1–B2) / c (C1–C2) / none (not stated) */
	english: string[];
	/** Remote tab: leave out offers already applied to (applied / interview) – on by default */
	hideApplied: boolean;
	/** offers marked "Reviewed" in the note */
	reviewed: ReviewedFilter;
	salary: boolean;
	days: number;
	sort: Sort;
	/** skills the offer should ask for (empty = no skills filter) */
	skills: string[];
	/** with `skills`: how many of them at least (1 = any) */
	minSkills: number;
	/** id of one of the user's sections (0 = all offers) */
	section: number;
}

/** List paging (also in the URL: ?page=2&size=150). */
export interface Paging {
	/** from 1 */
	page: number;
	size: number;
}
