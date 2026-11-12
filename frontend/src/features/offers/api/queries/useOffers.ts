// GET /api/offers – jedna strona ofert dla filtrów.
import { keepPreviousData, queryOptions, useQuery } from "@tanstack/react-query";
import { offerKeys } from "@/features/offers/api/keys";
import { toParams } from "@/features/offers/filters/model";
import type { Filters, OffersPage, Paging } from "@/features/offers/types";
import { http } from "@/shared/lib/http";

export function fetchOffers(params: URLSearchParams, signal?: AbortSignal): Promise<OffersPage> {
  return http.get<OffersPage>("/offers", { params, signal }).then((r) => r.data);
}

/** Parametry API dla strony: filtry + limit/offset wyliczone z numeru strony. */
export const offersPageParams = (filters: Filters, { page, size }: Paging) =>
  toParams(filters, { limit: size, offset: (page - 1) * size });

export function offersQueryOptions(filters: Filters, paging: Paging) {
  const params = offersPageParams(filters, paging);
  return queryOptions({
    queryKey: offerKeys.list(params.toString()),
    queryFn: ({ signal }) => fetchOffers(params, signal),
  });
}

/** Strona ofert; przy zmianie strony / filtrów zostaje poprzednia lista, dopóki nie przyjdzie nowa (bez migania). */
export function useOffers(filters: Filters, paging: Paging) {
  return useQuery({ ...offersQueryOptions(filters, paging), placeholderData: keepPreviousData });
}
