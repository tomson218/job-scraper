// GET /api/offers/<uid>/history – loaded only when the dialog opens (uid given).
import { queryOptions, useQuery } from '@tanstack/react-query';
import { offerKeys } from '@/features/offers/api/keys';
import type { OfferHistory } from '@/features/offers/types/history';
import type { Offer } from '@/features/offers/types/offer';
import { http } from '@/shared/lib/http/client';

export async function fetchOfferHistory(uid: Offer['uid'], signal?: AbortSignal): Promise<OfferHistory> {
	const response = await http.get<OfferHistory>(`/offers/${encodeURIComponent(uid)}/history`, { signal });
	return response.data;
}

export const offerHistoryQueryOptions = (uid: Offer['uid']) =>
	queryOptions({
		queryKey: offerKeys.history(uid),
		queryFn: ({ signal }) => fetchOfferHistory(uid, signal),
		// always fresh when the dialog opens – statuses change in many places
		staleTime: 0,
	});

export const useOfferHistory = (uid: Offer['uid'] | null) =>
	useQuery({ ...offerHistoryQueryOptions(uid ?? ''), enabled: uid !== null });
