import type { RuleAction, RuleWhen } from '@/features/settings/types/config';

export const ACTIONS: [key: string, label: string, action: RuleAction][] = [
	['starred', '★ to Starred', { starred: 1 }],
	['interesting', 'to Interesting', { status: 'interesting' }],
	['rejected', 'to Rejected', { status: 'rejected' }],
	['hidden', 'to Hidden', { status: 'hidden' }],
];
export const LEVELS: [string, string][] = [
	['junior', 'Junior'],
	['mid', 'Mid'],
	['senior', 'Senior'],
	['unknown', 'no level'],
];
export const ENGLISH_LEVELS: [string, string][] = [
	['a', 'A1–A2'],
	['b', 'B1–B2'],
	['c', 'C1–C2'],
	['none', 'not stated'],
];
/** the working time of an offer that does not state it */
export const NOT_STATED: [string, string] = ['none', 'not stated'];

const isStatusAction = (a: RuleAction): a is { status: 'interesting' | 'rejected' | 'hidden' } => 'status' in a;
export const actionKey = (a: RuleAction) => (isStatusAction(a) ? a.status : 'starred');
export const actionByKey = (key: string) => ACTIONS.find(([k]) => k === key)?.[2] ?? ACTIONS[0][2];
export const isIn = (list: string[] | undefined, v: string) => (list ?? []).includes(v);
export const toggled = (list: string[] | undefined, v: string) =>
	isIn(list, v) ? (list ?? []).filter(x => x !== v) : [...(list ?? []), v];
export const hasYearsLimit = (w: RuleWhen) => w.max_years != null;
export const kmFromInput = (v: string) => (v === '' ? null : Math.max(1, +v));
export const yearsFromInput = (v: string) => (v === '' ? null : Math.max(0, +v));
