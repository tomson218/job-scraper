// Job titles of a CV profile, picked with checkboxes – the same tidying as backend/scraper/cv/roles.py.
import type { CvProfile } from '@/features/cv/types/cvProfile';
import type { CvRoleOptions } from '@/features/cv/types/cvRoles';

type Roles = CvProfile['roles'];
export type RoleLimits = Pick<CvRoleOptions, 'max_roles' | 'max_length'>;

/** Used until GET /api/cv/roles answers (same as MAX_ROLES / MAX_ROLE_LENGTH in the backend). */
export const DEFAULT_ROLE_LIMITS: RoleLimits = { max_roles: 40, max_length: 80 };

/** Whitespace collapsed, list separators trimmed from the ends, cut to `maxLength`. */
export function cleanRole(raw: string, maxLength: number): string {
	const text = raw.replace(/\s+/g, ' ').replace(/^[\s,;|/\-–•*]+|[\s,;|/\-–•*]+$/g, '');
	return text.slice(0, maxLength).trim();
}

/** "Analityk Danych" = "analityk danych" = "Analityk danych" without Polish characters. */
const roleKey = (role: string) =>
	role
		.toLowerCase()
		.replace(/ł/g, 'l')
		.normalize('NFD')
		.replace(/\p{Diacritic}/gu, '');

/** Titles containing the searched text (case and Polish letters ignored); an empty search lists them all. */
export const searchRoles = (choices: Roles, query: string): Roles =>
	choices.filter(role => roleKey(role).includes(roleKey(query.trim())));

/** The search text can be added as a new title: not empty and not a title already offered. */
export const isNewRole = (choices: Roles, query: string, maxLength: number) => {
	const role = cleanRole(query, maxLength);
	return role !== '' && !hasRole(choices, role);
};

export const isSameRole = (a: string) => (b: string) => roleKey(a) === roleKey(b);
export const hasRole = (roles: Roles, role: string) => roles.some(isSameRole(role));
const isFirstCopy = (role: string, index: number, all: Roles) => all.findIndex(isSameRole(role)) === index;

/** The checkboxes: the offered titles, then every title already used in some profile – each once. */
export const roleChoices = (options: Roles, used: Roles): Roles => [...options, ...used].filter(isFirstCopy);

/** Ticks / unticks a title (case ignored); a full list takes no more. */
export function toggleRole(roles: Roles, role: string, limits: RoleLimits): Roles {
	if (hasRole(roles, role)) return roles.filter(r => !isSameRole(role)(r));
	if (isFull(roles, limits)) return roles;
	return [...roles, role];
}

export const isFull = (roles: Roles, limits: RoleLimits) => roles.length >= limits.max_roles;

/** Adds a typed title (tidied); an empty one, a repeat or a full list changes nothing. */
export function addRole(roles: Roles, typed: string, limits: RoleLimits): Roles {
	const role = cleanRole(typed, limits.max_length);
	if (!role) return roles;
	if (hasRole(roles, role)) return roles;
	if (isFull(roles, limits)) return roles;
	return [...roles, role];
}
