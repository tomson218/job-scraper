import type { QueryClient } from "@tanstack/react-query";
import { metaKeys } from "@/features/meta/api";

export const offerKeys = {
  all: ["offers"] as const,
  list: (params: string) => ["offers", params] as const,
  freshCount: ["offers-count", "fresh"] as const,
};

/** Po zmianach w bazie: liczniki w meta, lista ofert, licznik „nowych”. */
export function invalidateOfferData(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: metaKeys.all }),
    qc.invalidateQueries({ queryKey: offerKeys.freshCount }),
    qc.invalidateQueries({ queryKey: offerKeys.all }),
  ]);
}
