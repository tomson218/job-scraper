// General formatting (dates, lists) – shared by features.

const isYesterday = (days: number) => days === 1;
const isWithinMonth = (days: number) => days < 30;

function daysAgo(days: number, iso: string): string {
	if (isYesterday(days)) return 'yesterday';
	if (isWithinMonth(days)) return `${days} days ago`;
	return new Date(iso).toLocaleDateString('en-GB');
}

export function ago(iso?: string | null): string {
	if (!iso) return '';
	const s = (Date.now() - new Date(iso).getTime()) / 1000;
	if (Number.isNaN(s)) return '';
	if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
	if (s < 86400) return `${Math.round(s / 3600)} h ago`;
	return daysAgo(Math.round(s / 86400), iso);
}

export const dateTime = (iso: string) => new Date(iso).toLocaleString('en-GB');

export const splitList = (s?: string | null) => (s ? s.split(', ').filter(Boolean) : []);

/** Textarea text -> list (lines or commas). */
export const lines = (txt: string, commas = false) =>
	txt
		.split(commas ? /\n|,/ : /\n/)
		.map(x => x.trim())
		.filter(Boolean);
