// GET /api/offers/uids – identyfikatory WSZYSTKICH ofert pasujących do filtrów („zaznacz wszystkie pasujące”).
import { useCallback } from "react";
import { queryOptions, useQueryClient } from "@tanstack/react-query";
import { offerKeys } from "@/features/offers/api/keys";
import { toParams } from "@/features/offers/filters/model";
import type { Filters, MatchingUids } from "@/features/offers/types";
import { http } from "@/shared/lib/http";

export function fetchMatchingUids(params: URLSearchParams, signal?: AbortSignal): Promise<MatchingUids> {
  return http.get<MatchingUids>("/offers/uids", { params, signal }).then((r) => r.data);
}

export function matchingUidsQueryOptions(filters: Filters) {
  const params = toParams(filters);
  return queryOptions({
    queryKey: offerKeys.matchingUids(params.toString()),
    queryFn: ({ signal }) => fetchMatchingUids(params, signal),
    staleTime: 0, // zawsze świeża lista – oferty mogły zmienić status
  });
}

/** Pobieranie na żądanie (po kliknięciu), przez QueryClient – z tym samym cache i obsługą błędów co reszta. */
export function useFetchMatchingUids() {
  const qc = useQueryClient();
  return useCallback((filters: Filters) => qc.fetchQuery(matchingUidsQueryOptions(filters)), [qc]);
}
