// GET /api/offers/<uid>/text – the saved offer page text, loaded only when the dialog opens (uid given).
import { queryOptions, useQuery } from '@tanstack/react-query';
import { offerKeys } from '@/features/offers/api/keys';
import type { Offer } from '@/features/offers/types/offer';
import type { OfferText } from '@/features/offers/types/offerText';
import { http } from '@/shared/lib/http/client';

export async function fetchOfferText(uid: Offer['uid'], signal?: AbortSignal): Promise<OfferText> {
	const response = await http.get<OfferText>(`/offers/${encodeURIComponent(uid)}/text`, { signal });
	return response.data;
}

/** The text does not change once saved – no refetching. */
export const offerTextQueryOptions = (uid: Offer['uid']) =>
	queryOptions({
		queryKey: offerKeys.text(uid),
		queryFn: ({ signal }) => fetchOfferText(uid, signal),
		staleTime: Infinity,
	});

export const useOfferText = (uid: Offer['uid'] | null) =>
	useQuery({ ...offerTextQueryOptions(uid ?? ''), enabled: uid !== null });
