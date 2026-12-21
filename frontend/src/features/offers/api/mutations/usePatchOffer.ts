// PATCH /api/offers/<uid> – changing a single offer (status, star, note, CV sent).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { metaKeys } from '@/features/meta/api/keys';
import { offerKeys } from '@/features/offers/api/keys';
import { offersQueryOptions } from '@/features/offers/api/queries/useOffers';
import { fitsTab } from '@/features/offers/filters/model';
import { withState } from '@/features/offers/lib/offerState';
import type { Filters, Paging } from '@/features/offers/types/filters';
import type { Offer } from '@/features/offers/types/offer';
import type { OfferPatch, OffersPage, PatchOfferResult } from '@/features/offers/types/requests';
import { http } from '@/shared/lib/http/client';

export async function patchOffer(uid: Offer['uid'], patch: OfferPatch): Promise<PatchOfferResult> {
	const response = await http.patch<PatchOfferResult>(`/offers/${encodeURIComponent(uid)}`, patch);
	return response.data;
}

/** Changes an offer shown on the current page – immediately in the list (it disappears if it no longer fits the tab). */
export function usePatchOffer(filters: Filters, paging: Paging) {
	const qc = useQueryClient();
	const { queryKey } = offersQueryOptions(filters, paging);
	return useMutation({
		mutationFn: ({ uid, patch }: { uid: Offer['uid']; patch: OfferPatch }) => patchOffer(uid, patch),
		onMutate: async ({ uid, patch }) => {
			await qc.cancelQueries({ queryKey });
			const prev = qc.getQueryData<OffersPage>(queryKey);
			qc.setQueryData<OffersPage>(queryKey, page => {
				if (!page) return page;
				const offers = page.offers.flatMap(o => {
					if (o.uid !== uid) return [o];
					const next: Offer = withState(o, patch);
					return fitsTab(next, filters) ? [next] : [];
				});
				return { offers, total: page.total - (page.offers.length - offers.length) };
			});
			return { prev };
		},
		onError: (_e, _v, ctx) => {
			if (ctx?.prev) qc.setQueryData(queryKey, ctx.prev);
		},
		onSettled: () =>
			Promise.all([
				qc.invalidateQueries({ queryKey: metaKeys.all }),
				// other pages / tabs are refetched; the current one is filled up with an offer from the next page
				qc.invalidateQueries({ queryKey: offerKeys.all }),
			]),
	});
}
