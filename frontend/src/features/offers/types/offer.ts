// A job offer returned by GET /api/offers.
import type { EnglishLevel } from '@/features/offers/types/english';
import type { CvMatch, Fit } from '@/features/offers/types/fit';
import type { Repost } from '@/features/offers/types/repost';
import type { SalaryCompare } from '@/features/offers/types/salaryCompare';
import type { OfferStatus } from '@/features/offers/types/status';

export type Level = 'junior' | 'mid' | 'senior';

/** Result of checking whether the offer is still on the job board (null = not checked). */
export type Alive = 'ok' | 'dead' | 'unknown' | '' | null;

/** Work mode: remote = fully remote possible (the `remote` field), hybrid, office, "" = unknown. */
export type WorkMode = 'remote' | 'hybrid' | 'office' | '';

/** The same offer on another job board. */
export interface OfferElsewhere {
	source: string;
	url: string;
}

export interface Offer {
	uid: string;
	/** job board key (e.g. "justjoin") */
	source: OfferElsewhere['source'];
	url: OfferElsewhere['url'];
	title: string;
	company?: string | null;
	location?: string | null;
	remote?: number | boolean | null;
	level?: Level | null;
	salary_text?: string | null;
	/** the salary as the job board gave it, per `salary_period` */
	salary_min?: number | null;
	salary_max?: number | null;
	salary_month_min?: number | null;
	salary_month_max?: number | null;
	salary_currency?: string | null;
	salary_period?: string | null;
	/** matching phrases, separated by ", " */
	keywords?: string | null;
	/** technologies, separated by ", " */
	tags?: string | null;
	status: OfferStatus;
	starred: number;
	note?: string | null;
	published_at?: string | null;
	/** end date: when the online check first found the offer gone (null while it is online) */
	expired_at?: string | null;
	/** job category key, e.g. "backend" ("other" when nothing matched) */
	category?: string | null;
	/** job subcategory key, e.g. "backend.python" (null = only the category is known) */
	subcategory?: string | null;
	first_seen: string;
	alive?: Alive;
	alive_note?: string | null;
	alive_checked?: string | null;
	also_on?: OfferElsewhere[];
	variants?: number;
	repost?: Repost | null;
	salary_compare?: SalaryCompare | null;
	contracts: string[];
	/** working time named in the offer: full / part / temp (empty = not stated) */
	employment: string[];
	voivodeships: string[];
	fit: Fit | null;
	/** all CV profiles from the best matching (empty list when there are no profiles) */
	cv_ranking?: CvMatch[];
	/** id of the CV profile used to apply */
	applied_cv?: CvMatch['profile'] | null;
	work_mode?: WorkMode | null;
	/** 1 = location only abroad (e.g. "Zdalnie, Lisbon") */
	abroad?: number | null;
	/** required years of experience from the offer page (null = not given / not checked) */
	req_years?: number | null;
	/** required English from the offer page (null = page not read yet) */
	english?: EnglishLevel | null;
	/** the offer / applying on the employer’s site */
	company_url?: string | null;
	/** excluding phrases found in the offer text */
	content_flags?: string[];
	/** the automatic rule that changed the offer */
	rule_applied?: string | null;
	rule_name?: string | null;
	status_changed?: string | null;
	/** interview date and time, local "YYYY-MM-DDTHH:MM" */
	interview_at?: string | null;
	/** driving from home (Settings → Commute) to the nearest workplace of the offer */
	travel_km?: number | null;
	travel_min?: number | null;
	/** where the drive was computed to, e.g. "Grzegórzki, Kraków" */
	travel_place?: string | null;
	/** how many days without a reply after applying (only when the follow-up threshold has passed) */
	followup_due?: number | null;
	/** requirements (the /requirements view) the offer clearly breaks – only marked, never auto-rejected */
	req_issues?: string[];
	/** the offer page text is saved (kept for applied offers – GET /api/offers/<uid>/text) */
	has_text?: boolean;
	/** ids of the user's sections the offer is in */
	sections?: number[];
	/** with the skills filter: the chosen skills this offer asks for (null without the filter) */
	skill_hits?: string[] | null;
	page_text_at?: string | null;
}
