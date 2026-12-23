import type { Meta } from '@/features/meta/types/meta';
import type { RuleWhen } from '@/features/settings/types/config';
import { categoryLabels } from '@/shared/common/categories';
import { ENGLISH_LEVELS, LEVELS, NOT_STATED } from '@/features/rules/lib/ruleCard';
import { label as tl, t } from '@/shared/translations/translate';

type Labels = [key: string, label: string][];

const hasItems = (list: string[] | undefined): list is string[] => !!list?.length;
const hasNumber = (n: number | null | undefined): n is number => n != null && n > 0;

/** "B1–B2, C1–C2": the labels of the chosen keys (an unknown key is shown as it is). */
function named(list: string[], labels: Labels): string {
	return list.map(k => tl(labels.find(([key]) => key === k)?.[1] ?? k)).join(', ');
}

function locationParts(w: RuleWhen, meta: Meta): string[] {
	const parts: string[] = [];
	if (w.remote) parts.push(t('remote from Poland'));
	if (w.my_voi) parts.push(t('my regions'));
	if (hasNumber(w.max_km)) parts.push(t('Commute: up to {km} km', { km: w.max_km }));
	if (hasItems(w.voi)) parts.push(named(w.voi, meta.voivodeships));
	// the location conditions are OR-ed – one summary item
	return parts.length ? [parts.join(` ${t('or')} `)] : [];
}

function listParts(w: RuleWhen, meta: Meta): string[] {
	const parts: string[] = [];
	if (hasItems(w.english)) parts.push(`${t('English')}: ${named(w.english, ENGLISH_LEVELS)}`);
	if (hasItems(w.employment))
		parts.push(`${t('Working time')}: ${named(w.employment, [...meta.employment_types, NOT_STATED])}`);
	if (hasItems(w.contract_only))
		parts.push(`${t('Contract')} ${t('only:')} ${named(w.contract_only, meta.contracts)}`);
	if (hasItems(w.contract_any))
		parts.push(`${t('Contract')} ${t('contains:')} ${named(w.contract_any, meta.contracts)}`);
	if (hasItems(w.levels)) parts.push(`${t('Level')}: ${named(w.levels, LEVELS)}`);
	return parts;
}

function categoryParts(w: RuleWhen, meta: Meta): string[] {
	if (!hasItems(w.categories)) return [];
	return [`${t('Category')}: ${categoryLabels(meta.categories, w.categories)}`];
}

function otherParts(w: RuleWhen): string[] {
	const parts: string[] = [];
	if (w.abroad_remote) parts.push(t('remote from abroad only'));
	if (w.max_years != null)
		parts.push(t('Experience: up to {count} year|Experience: up to {count} years', { count: w.max_years }));
	if (hasItems(w.title_any)) parts.push(`${t('title contains')} ${w.title_any.join(', ')}`);
	if (hasItems(w.company_any)) parts.push(`${t('company contains')} ${w.company_any.join(', ')}`);
	if (hasNumber(w.min_salary)) parts.push(`${t('salary from')} ${w.min_salary} ${t('PLN/month')}`);
	return parts;
}

/** The conditions of a rule in a few words each, e.g. ["remote from Poland or małopolskie", "English: B1–B2"]. */
export function describeWhen(w: RuleWhen, meta: Meta): string[] {
	return [...locationParts(w, meta), ...listParts(w, meta), ...categoryParts(w, meta), ...otherParts(w)];
}
