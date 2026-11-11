// Kształty zapytań i odpowiedzi API ofert (GET /api/offers, /api/offers/uids, PATCH, POST /bulk).
import type { Offer } from "@/features/offers/types/offer";
import type { OfferStatus } from "@/features/offers/types/status";

export interface OffersPage {
  offers: Offer[];
  total: number;
}

/** Pola, które można zmienić na pojedynczej ofercie. */
export interface OfferPatch {
  status?: OfferStatus;
  starred?: number;
  note?: string;
  applied_cv?: string | null;
}

/** Wynik GET /api/offers/uids – wszystkie oferty pasujące do filtrów (nie tylko załadowana strona). */
export interface MatchingUids {
  uids: string[];
  total: number;
}

/** Zmiana wielu ofert naraz. */
export interface BulkUpdate {
  uids: string[];
  status?: OfferStatus;
  starred?: number;
}
