// The last viewed list view (with filters) – the "Oferty" menu link and the return after scraping come back here.
import type { Tab } from '@/features/offers/types/status';

const KEY = 'jobs.lastOffersPath';
const DEFAULT = '/offers/active';

export function rememberOffersPath(path: string) {
	try {
		sessionStorage.setItem(KEY, path);
	} catch {
		/* private mode etc. */
	}
}

export function lastOffersPath(): string {
	try {
		return sessionStorage.getItem(KEY) ?? DEFAULT;
	} catch {
		return DEFAULT;
	}
}

/** The same view (filters) but another tab and the first page – e.g. "Nowe" after scraping offers. */
export function lastOffersPathFor(tab: Tab): string {
	const url = new URL(lastOffersPath(), 'http://x');
	url.searchParams.delete('page');
	const qs = url.searchParams.toString();
	return `/offers/${tab}${qs ? `?${qs}` : ''}`;
}
