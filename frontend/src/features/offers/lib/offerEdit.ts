// The admin's "Edit offer" form: the offer as form text, the checks, and the changed fields only.
import type { Offer } from '@/features/offers/types/offer';
import type { OfferEdit, SalaryPeriod } from '@/features/offers/types/requests';

/** The form keeps every field as text (inputs); numbers are parsed when sending. */
export interface OfferEditForm {
	title: string;
	company: string;
	location: string;
	level: NonNullable<OfferEdit['level']>;
	salary_min: string;
	salary_max: string;
	salary_currency: string;
	salary_period: SalaryPeriod;
}

const AMOUNT_FIELDS: readonly (keyof OfferEditForm)[] = ['salary_min', 'salary_max'];
const LEVELS: readonly string[] = ['junior', 'mid', 'senior'];
const PERIODS: readonly string[] = ['month', 'hour', 'day', 'year'];

const isLevel = (value: unknown): value is OfferEditForm['level'] => LEVELS.includes(String(value));
const isPeriod = (value: unknown): value is SalaryPeriod => PERIODS.includes(String(value));
const numberText = (value: number | null | undefined) => String(value ?? '');
const isAmountField = (key: keyof OfferEditForm) => AMOUNT_FIELDS.includes(key);
const isBlank = (text: string) => text.trim() === '';

export function toForm(o: Offer): OfferEditForm {
	return {
		title: o.title,
		company: o.company ?? '',
		location: o.location ?? '',
		level: isLevel(o.level) ? o.level : '',
		salary_min: numberText(o.salary_min),
		salary_max: numberText(o.salary_max),
		salary_currency: o.salary_currency ?? '',
		salary_period: isPeriod(o.salary_period) ? o.salary_period : '',
	};
}

/** '' = no amount; otherwise the number, or NaN when the text is not a number of at least 0. */
function amount(text: string): number | null {
	if (isBlank(text)) return null;
	const value = Number(text.trim().replace(',', '.'));
	return value >= 0 ? value : Number.NaN;
}

const isBadAmount = (value: number | null) => Number.isNaN(value);
const isGiven = (value: number | null): value is number => value !== null;
const isReversed = (low: number, high: number) => low > high;

/** The reason the form cannot be saved, or null when it can. */
export function formProblem(form: OfferEditForm): 'title' | 'amount' | 'range' | null {
	const low = amount(form.salary_min);
	const high = amount(form.salary_max);
	if (isBlank(form.title)) return 'title';
	if (isBadAmount(low) || isBadAmount(high)) return 'amount';
	if (isGiven(low) && isGiven(high) && isReversed(low, high)) return 'range';
	return null;
}

const isChanged = (form: OfferEditForm, before: OfferEditForm, key: keyof OfferEditForm) =>
	form[key].trim() !== before[key].trim();

/** Only the fields the admin changed, ready to send (text trimmed, amounts as numbers). */
export function changedFields(form: OfferEditForm, offer: Offer): OfferEdit {
	const before = toForm(offer);
	const changed = (Object.keys(form) as (keyof OfferEditForm)[]).filter(key => isChanged(form, before, key));
	return changed.reduce<OfferEdit>((edit, key) => {
		const value = form[key].trim();
		return { ...edit, [key]: isAmountField(key) ? amount(value) : value };
	}, {});
}

export const hasChanges = (edit: OfferEdit) => Object.keys(edit).length > 0;
