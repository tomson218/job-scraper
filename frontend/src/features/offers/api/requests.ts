// Żądania HTTP feature'a „oferty” – bez Reacta; używane przez hooki w queries.ts / mutations.ts.
import { http } from "@/shared/lib/http";
import type { BulkUpdate, MatchingUids, OfferPatch, OffersPage } from "@/features/offers/types";

export const offersApi = {
  list: (params: URLSearchParams, signal?: AbortSignal) =>
    http.get<OffersPage>("/offers", { params, signal }).then((r) => r.data),

  /** Wszystkie uid pasujące do filtrów – do „zaznacz wszystkie pasujące”. */
  matchingUids: (params: URLSearchParams) =>
    http.get<MatchingUids>("/offers/uids", { params }).then((r) => r.data),

  patch: (uid: string, patch: OfferPatch) =>
    http.patch<{ ok: boolean }>(`/offers/${encodeURIComponent(uid)}`, patch).then((r) => r.data),

  bulk: (body: BulkUpdate) =>
    http.post<{ updated: number }>("/offers/bulk", body).then((r) => r.data),

  markSeen: () =>
    http.post<{ last_seen_at: string }>("/seen").then((r) => r.data),
};

/** Link do pobrania przefiltrowanej listy jako .xlsx (zwykły <a href>, nie XHR). */
export const exportXlsxUrl = (params: URLSearchParams) => http.getUri({ url: "/export.xlsx", params });
