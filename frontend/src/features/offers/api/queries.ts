import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { toParams } from "@/features/offers/filters/model";
import type { Filters } from "@/features/offers/types";
import { offerKeys } from "@/features/offers/api/keys";
import { offersApi } from "@/features/offers/api/requests";

export const PAGE_SIZE = 150;

/** Lista ofert dla bieżących filtrów, stronicowana („Pokaż więcej”). */
export function useOffers(filters: Filters) {
  return useInfiniteQuery({
    queryKey: offerKeys.list(toParams(filters).toString()),
    queryFn: ({ pageParam, signal }) =>
      offersApi.list(toParams(filters, { limit: PAGE_SIZE, offset: pageParam }), signal),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const loaded = pages.reduce((n, p) => n + p.offers.length, 0);
      return loaded < last.total ? loaded : undefined;
    },
    placeholderData: keepPreviousData, // bez migania listy przy zmianie filtrów
  });
}

/** Liczba ofert w zakładce „Nowe”. */
export const useFreshCount = () =>
  useQuery({
    queryKey: offerKeys.freshCount,
    queryFn: ({ signal }) => offersApi.list(new URLSearchParams({ status: "fresh", limit: "1" }), signal),
    select: (d) => d.total,
  });
