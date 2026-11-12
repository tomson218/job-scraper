// GET /api/offers?status=fresh&limit=1 – liczba ofert w zakładce „Nowe” (z pola `total`).
import { queryOptions, useQuery } from "@tanstack/react-query";
import { offerKeys } from "@/features/offers/api/keys";
import { fetchOffers } from "@/features/offers/api/queries/useOffers";

export const freshCountQueryOptions = () =>
  queryOptions({
    queryKey: offerKeys.freshCount(),
    queryFn: ({ signal }) => fetchOffers(new URLSearchParams({ status: "fresh", limit: "1" }), signal),
    select: (page) => page.total,
  });

export const useFreshCount = () => useQuery(freshCountQueryOptions());
