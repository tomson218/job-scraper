// General formatting (dates, lists) – shared by features.
import { locale } from '@/shared/translations/language';
import { t } from '@/shared/translations/translate';

const isYesterday = (days: number) => days === 1;
const isWithinMonth = (days: number) => days < 30;

function daysAgo(days: number, iso: string): string {
	if (isYesterday(days)) return t('yesterday');
	if (isWithinMonth(days)) return t('{count} day ago|{count} days ago', { count: days });
	return new Date(iso).toLocaleDateString(locale());
}

export function ago(iso?: string | null): string {
	if (!iso) return '';
	const s = (Date.now() - new Date(iso).getTime()) / 1000;
	if (Number.isNaN(s)) return '';
	if (s < 3600) return t('{count} min ago', { count: Math.max(1, Math.round(s / 60)) });
	if (s < 86400) return t('{count} h ago', { count: Math.round(s / 3600) });
	return daysAgo(Math.round(s / 86400), iso);
}

export const dateTime = (iso: string) => new Date(iso).toLocaleString(locale());

export const splitList = (s?: string | null) => (s ? s.split(', ').filter(Boolean) : []);

/** Textarea text -> list (lines or commas). */
export const lines = (txt: string, commas = false) =>
	txt
		.split(commas ? /\n|,/ : /\n/)
		.map(x => x.trim())
		.filter(Boolean);
