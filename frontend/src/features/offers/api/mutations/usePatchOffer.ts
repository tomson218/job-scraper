// PATCH /api/offers/<uid> – zmiana jednej oferty (status, gwiazdka, notatka, wysłane CV).
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { metaKeys } from "@/features/meta/api/keys";
import { offerKeys } from "@/features/offers/api/keys";
import { offersQueryOptions } from "@/features/offers/api/queries/useOffers";
import { fitsTab } from "@/features/offers/filters/model";
import type { Filters, Offer, OfferPatch, OffersPage, Paging, PatchOfferResult } from "@/features/offers/types";
import { http } from "@/shared/lib/http";

export function patchOffer(uid: Offer["uid"], patch: OfferPatch): Promise<PatchOfferResult> {
  return http.patch<PatchOfferResult>(`/offers/${encodeURIComponent(uid)}`, patch).then((r) => r.data);
}

/** Zmiana oferty widocznej na bieżącej stronie – od razu w liście (znika, jeśli przestaje pasować do zakładki). */
export function usePatchOffer(filters: Filters, paging: Paging) {
  const qc = useQueryClient();
  const { queryKey } = offersQueryOptions(filters, paging);
  return useMutation({
    mutationFn: ({ uid, patch }: { uid: Offer["uid"]; patch: OfferPatch }) => patchOffer(uid, patch),
    onMutate: async ({ uid, patch }) => {
      await qc.cancelQueries({ queryKey });
      const prev = qc.getQueryData<OffersPage>(queryKey);
      qc.setQueryData<OffersPage>(queryKey, (page) => {
        if (!page) return page;
        const offers = page.offers.flatMap((o) => {
          if (o.uid !== uid) return [o];
          const next: Offer = { ...o, ...patch };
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
        // inne strony / zakładki pobiorą się na nowo; bieżąca uzupełni się ofertą z następnej strony
        qc.invalidateQueries({ queryKey: offerKeys.all }),
      ]),
  });
}
