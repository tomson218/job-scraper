// Offer-specific labels and formatting.
import type { Offer } from '@/features/offers/types/offer';
import type { OfferStatus } from '@/features/offers/types/status';
import type { TextKey } from '@/shared/translations/dictionary';
import { locale } from '@/shared/translations/language';
import { t } from '@/shared/translations/translate';

export const STATUS_LABEL: Record<OfferStatus, TextKey> = {
	interesting: 'Interesting',
	applied: 'Applied',
	interview: 'Interview',
	rejected: 'Rejected',
	hidden: 'Hidden',
	expired: 'Expired',
	new: 'New',
};
export const LEVEL_TXT = { 1: 'Junior / internship', 2: 'Mid', 3: 'all' } as const satisfies Record<number, TextKey>;
export const LEVEL_BADGE = { junior: 'Junior', mid: 'Mid', senior: 'Senior' } as const satisfies Record<
	string,
	TextKey
>;
/** working time badge text (GET /api/meta employment_types) */
export const EMPLOYMENT_BADGE: Record<string, TextKey> = { full: 'Full-time', part: 'Part-time', temp: 'Temporary' };

const fmt = (n: NonNullable<Offer['salary_month_min']>) => Math.round(n).toLocaleString(locale());

/** Salary range to display: `main` – converted to a month, `orig` – the original from the job board (in the tooltip). */
export function salaryLabel(o: Offer): { main: string; orig: NonNullable<Offer['salary_text']> } {
	if (o.salary_month_min) {
		const lo = o.salary_month_min,
			hi = o.salary_month_max;
		const rng = hi && hi !== lo ? `${fmt(lo)}–${fmt(hi)}` : fmt(lo);
		const cur = o.salary_currency || 'PLN';
		const conv = o.salary_period && o.salary_period !== 'month' ? ' ≈' : '';
		return {
			main: `${conv}${t('{amount} {currency}/month', { amount: rng, currency: cur })}`,
			orig: conv ? (o.salary_text ?? '') : '',
		};
	}
	return { main: o.salary_text || '', orig: '' };
}

const CONTRACT_TAG =
	/^(uop|b2b|permanent|mandate_contract|specific-task_contract|internship|umowa .*|kontrakt b2b|zlecenie|o dzieło|staż)$/i;
/** `tag` – a single technology / tag from the Offer["tags"] field (separated by ", "). */
export const isContractTag = (tag: string) => CONTRACT_TAG.test(tag.trim());
