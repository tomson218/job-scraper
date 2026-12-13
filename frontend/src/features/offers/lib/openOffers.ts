// Opening many offers at once in new browser tabs (the selected offers bar).
import type { Offer } from '@/features/offers/types/offer';

/** Opens a URL in a new tab; null = the browser blocked the pop-up. */
export type OpenTab = (url: Offer['url']) => Window | null;

export interface OpenedTabs {
	opened: number;
	/** offers whose tab the browser's pop-up blocker stopped (to be opened one per click) */
	blocked: Offer[];
}

/** No "noopener" flag – with it window.open always returns null and a blocked tab could not be told apart. */
const openInNewTab: OpenTab = url => {
	const tab = window.open(url, '_blank');
	if (tab) tab.opener = null; // the job board page gets no access to the panel
	return tab;
};

const isBlocked = (tab: Window | null) => tab === null;

/**
 * Opens every offer (its job board page) in a new tab and returns the ones the browser blocked.
 * Without the pop-up permission Chrome / Edge / Firefox allow one new tab per click, so usually only the first opens.
 */
export function openOffers(offers: Offer[], open: OpenTab = openInNewTab): OpenedTabs {
	const blocked = offers.filter(o => isBlocked(open(o.url)));
	return { opened: offers.length - blocked.length, blocked };
}
