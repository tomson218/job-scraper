// Requirements <-> form draft conversion (pure logic, no React).
import { lines } from '@/shared/lib/format';
import type { RequirementsDraft } from '@/features/requirements/types/draft';
import type { Requirements } from '@/features/requirements/types/requirements';

const numberText = (n: number | null) => (n == null ? '' : String(n));
const listText = (items: string[]) => items.join('\n');

/** '9 000' / '9000,5' -> 9000; empty or not positive -> null (not set). */
export function toAmount(text: string): number | null {
	const n = Math.floor(Number(text.replace(/\s/g, '').replace(',', '.')));
	const isPositive = Number.isFinite(n) && n > 0;
	return isPositive ? n : null;
}

export const toRequirementsDraft = (r: Requirements): RequirementsDraft => ({
	...structuredClone(r),
	min_salary_uop: numberText(r.min_salary_uop),
	min_salary_b2b: numberText(r.min_salary_b2b),
	desired_salary: numberText(r.desired_salary),
	max_km: numberText(r.max_km),
	max_minutes: numberText(r.max_minutes),
	avoid_skills: listText(r.avoid_skills),
	want_skills: listText(r.want_skills),
	benefits: listText(r.benefits),
});

export const fromRequirementsDraft = (d: RequirementsDraft): Requirements => ({
	...d,
	min_salary_uop: toAmount(d.min_salary_uop),
	min_salary_b2b: toAmount(d.min_salary_b2b),
	desired_salary: toAmount(d.desired_salary),
	max_km: toAmount(d.max_km),
	max_minutes: toAmount(d.max_minutes),
	avoid_skills: lines(d.avoid_skills, true),
	want_skills: lines(d.want_skills, true),
	benefits: lines(d.benefits, true),
});
