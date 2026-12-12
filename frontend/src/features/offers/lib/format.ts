// Offer-specific labels and formatting.
import type { Offer } from '@/features/offers/types/offer';
import type { OfferStatus } from '@/features/offers/types/status';

export const STATUS_LABEL: Record<OfferStatus, string> = {
	interesting: 'Interesting',
	applied: 'Applied',
	interview: 'Interview',
	rejected: 'Rejected',
	hidden: 'Hidden',
	new: 'New',
};
export const LEVEL_TXT = { 1: 'Junior / internship', 2: 'Mid', 3: 'all' } as const;
export const LEVEL_BADGE = { junior: 'Junior', mid: 'Mid', senior: 'Senior' } as const;
/** working time badge text (GET /api/meta employment_types) */
export const EMPLOYMENT_BADGE: Record<string, string> = { full: 'Full-time', part: 'Part-time', temp: 'Temporary' };

const fmt = (n: NonNullable<Offer['salary_month_min']>) => Math.round(n).toLocaleString('en-GB');

/** Salary range to display: `main` – converted to a month, `orig` – the original from the job board (in the tooltip). */
export function salaryLabel(o: Offer): { main: string; orig: NonNullable<Offer['salary_text']> } {
	if (o.salary_month_min) {
		const lo = o.salary_month_min,
			hi = o.salary_month_max;
		const rng = hi && hi !== lo ? `${fmt(lo)}–${fmt(hi)}` : fmt(lo);
		const cur = o.salary_currency || 'PLN';
		const conv = o.salary_period && o.salary_period !== 'month' ? ' ≈' : '';
		return { main: `${conv}${rng} ${cur}/month`, orig: conv ? (o.salary_text ?? '') : '' };
	}
	return { main: o.salary_text || '', orig: '' };
}

const CONTRACT_TAG =
	/^(uop|b2b|permanent|mandate_contract|specific-task_contract|internship|umowa .*|kontrakt b2b|zlecenie|o dzieło|staż)$/i;
/** `t` – a single technology / tag from the Offer["tags"] field (separated by ", "). */
export const isContractTag = (t: string) => CONTRACT_TAG.test(t.trim());
