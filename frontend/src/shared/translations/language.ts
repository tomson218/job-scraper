// The panel language: English (default) or Polish. Kept in the browser (also before logging in) and, for a logged-in
// user, in their account settings (`ui_language`) – see features/settings/hooks/useAccountLanguage.ts.

export const LANGUAGES = ['en', 'pl'] as const;
export type Language = (typeof LANGUAGES)[number];

/** Each language in its own words – the same in both panel languages. */
export const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', pl: 'Polski' };

const KEY = 'jobs.language';
const DEFAULT: Language = 'en';
const LOCALES: Record<Language, string> = { en: 'en-GB', pl: 'pl-PL' };

export const isLanguage = (value: unknown): value is Language => LANGUAGES.some(l => l === value);

function stored(): Language {
	try {
		const value = localStorage.getItem(KEY);
		return isLanguage(value) ? value : DEFAULT;
	} catch {
		return DEFAULT;
	}
}

let current: Language = stored();
const listeners = new Set<() => void>();

export const getLanguage = (): Language => current;

/** Locale for dates and numbers (`toLocaleString`). */
export const locale = (): string => LOCALES[current];

export function setLanguage(language: Language) {
	if (language === current) return;
	current = language;
	try {
		localStorage.setItem(KEY, language);
	} catch {
		/* private mode etc. */
	}
	document.documentElement.lang = language;
	listeners.forEach(listener => listener());
}

export function subscribeLanguage(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

/** Tests: back to the default between tests (localStorage is cleared separately). */
export function resetLanguage() {
	current = DEFAULT;
	document.documentElement.lang = DEFAULT;
}
