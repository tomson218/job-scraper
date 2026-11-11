import { useMutation, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { metaKeys } from "@/features/meta/api";
import { fitsTab, toParams } from "@/features/offers/filters/model";
import type { Filters } from "@/features/offers/types";
import type { BulkUpdate, Offer, OfferPatch, OffersPage } from "@/features/offers/types";
import { invalidateOfferData, offerKeys } from "@/features/offers/api/keys";
import { offersApi } from "@/features/offers/api/requests";

type OffersData = InfiniteData<OffersPage, number>;

/** Zmiana jednej oferty – optymistycznie w bieżącej liście (znika, jeśli przestaje pasować do zakładki). */
export function usePatchOffer(filters: Filters) {
  const qc = useQueryClient();
  const key = offerKeys.list(toParams(filters).toString());
  return useMutation({
    mutationFn: ({ uid, patch }: { uid: string; patch: OfferPatch }) => offersApi.patch(uid, patch),
    onMutate: async ({ uid, patch }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<OffersData>(key);
      // inne (nieaktywne) kombinacje filtrów pobiorą się na nowo, gdy do nich wrócisz
      qc.invalidateQueries({ queryKey: offerKeys.all, refetchType: "none" });
      qc.setQueryData<OffersData>(key, (data) => data && {
        ...data,
        pages: data.pages.map((pg) => {
          let removed = 0;
          const offers = pg.offers.flatMap((o) => {
            if (o.uid !== uid) return [o];
            const next: Offer = { ...o, ...patch };
            if (fitsTab(next, filters)) return [next];
            removed++;
            return [];
          });
          return { offers, total: pg.total - removed };
        }),
      });
      return { prev };
    },
    onError: (_e, _v, ctx) => ctx?.prev && qc.setQueryData(key, ctx.prev),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: metaKeys.all });
      qc.invalidateQueries({ queryKey: offerKeys.freshCount });
    },
  });
}

export function useBulkUpdate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: BulkUpdate) => offersApi.bulk(body),
    onSuccess: () => invalidateOfferData(qc),
  });
}

/** „Oznacz jako przejrzane” – wszystko, co jest teraz, przestaje być „nowe”. */
export function useMarkSeen() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: offersApi.markSeen,
    onSuccess: () => invalidateOfferData(qc),
  });
}
