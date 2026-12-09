// TanStack Query keys for offers (hierarchical – invalidating `all` covers the lists and the uids).
import type { QueryClient } from '@tanstack/react-query';
import { metaKeys } from '@/features/meta/api/keys';

export const offerKeys = {
	all: ['offers'] as const,
	lists: () => [...offerKeys.all, 'list'] as const,
	/** one page of the list – `params` are the URL parameters (filters + limit/offset) */
	list: (params: string) => [...offerKeys.lists(), params] as const,
	matchingUids: (params: string) => [...offerKeys.all, 'uids', params] as const,
	freshCount: () => [...offerKeys.all, 'fresh-count'] as const,
	/** the application timeline of one offer */
	history: (uid: string) => [...offerKeys.all, 'history', uid] as const,
	/** the saved page text of one offer */
	text: (uid: string) => [...offerKeys.all, 'text', uid] as const,
};

/** After changes in the database: the counters in meta, the offer lists, the "new" counter. */
export function invalidateOfferData(qc: QueryClient) {
	return Promise.all([
		qc.invalidateQueries({ queryKey: metaKeys.all }),
		qc.invalidateQueries({ queryKey: offerKeys.all }),
	]);
}
