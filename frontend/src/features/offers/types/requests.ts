// Offer API request and response shapes – fields take their types from `Offer` / `Meta` so definitions are not copied.
import type { Meta } from '@/features/meta/types/meta';
import type { Paging } from '@/features/offers/types/filters';
import type { Offer } from '@/features/offers/types/offer';
import type { CalendarSync } from '@/shared/common/calendarSync';

export interface OffersPage {
	offers: Offer[];
	/** the number of ALL offers matching the filters (for counting pages) */
	total: number;
}

/** Result window for the API (?limit=&offset=) – computed from the page number and size. */
export interface PageWindow {
	limit: Paging['size'];
	/** how many matching offers to skip: (page − 1) × size */
	offset: OffersPage['total'];
}

/** Fields that can be changed on a single offer (PATCH /api/offers/<uid>). */
export type OfferPatch = Partial<
	Pick<Offer, 'status' | 'starred' | 'note' | 'applied_cv' | 'company_url' | 'interview_at'>
>;

/** Pay period an admin can choose for a salary ('' = not stated). */
export type SalaryPeriod = 'month' | 'hour' | 'day' | 'year' | '';

/**
 * An admin's correction of the shared fields (PATCH /api/admin/offers/<uid>) – only the fields sent change, and the
 * next fetch from the job board keeps them.
 */
export interface OfferEdit {
	title?: Offer['title'];
	company?: string;
	location?: string;
	level?: NonNullable<Offer['level']> | '';
	salary_min?: number | null;
	salary_max?: number | null;
	salary_currency?: string;
	salary_period?: SalaryPeriod;
}

/** Response of PATCH /api/admin/offers/<uid>: every column written (the changes plus the computed ones). */
export interface EditOfferResult {
	ok: boolean;
	changed: Record<string, unknown>;
}

/** POST /api/offers/<uid>/followup */
export type FollowupAction = 'reminded' | 'replied' | 'declined' | 'interview';

/** Response of PATCH /api/offers/<uid> – `ok` = false when there is no offer with that uid. */
/** With Google Calendar on, a changed interview date also says what happened to its event. */
export interface PatchOfferResult extends CalendarSync {
	ok: boolean;
}

/** Result of GET /api/offers/uids – all offers matching the filters (not just the current page). */
export interface MatchingUids {
	uids: Offer['uid'][];
	total: OffersPage['total'];
}

/**
 * Changing many offers at once (POST /api/offers/bulk): status or star, or `note_append` – a line added at the end
 * of every note (nothing is overwritten; offers that already have that text are skipped).
 */
export type BulkUpdate = { uids: MatchingUids['uids'] } & Partial<Pick<Offer, 'status' | 'starred'>> & {
		note_append?: NonNullable<Offer['note']>;
	};

/** Response of POST /api/offers/bulk – how many offers were changed. */
export interface BulkUpdateResult {
	updated: OffersPage['total'];
}

/** Response of POST /api/seen. */
export interface MarkSeenResult {
	last_seen_at: Meta['last_seen_at'];
}
