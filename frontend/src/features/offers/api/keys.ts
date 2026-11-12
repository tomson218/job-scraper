// Klucze zapytań TanStack Query dla ofert (hierarchiczne – unieważnienie `all` obejmuje listy i uid).
import type { QueryClient } from "@tanstack/react-query";
import { metaKeys } from "@/features/meta/api/keys";

export const offerKeys = {
  all: ["offers"] as const,
  lists: () => [...offerKeys.all, "list"] as const,
  /** jedna strona listy – `params` to parametry URL (filtry + limit/offset) */
  list: (params: string) => [...offerKeys.lists(), params] as const,
  matchingUids: (params: string) => [...offerKeys.all, "uids", params] as const,
  freshCount: () => [...offerKeys.all, "fresh-count"] as const,
};

/** Po zmianach w bazie: liczniki w meta, listy ofert, licznik „nowych”. */
export function invalidateOfferData(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: metaKeys.all }),
    qc.invalidateQueries({ queryKey: offerKeys.all }),
  ]);
}
