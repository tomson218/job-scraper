// Kształty zapytań i odpowiedzi API ofert – pola biorą typy z `Offer`, żeby nie kopiować definicji.
import type { Offer } from "@/features/offers/types/offer";

export interface OffersPage {
  offers: Offer[];
  /** liczba WSZYSTKICH ofert pasujących do filtrów (do liczenia stron) */
  total: number;
}

/** Pola, które można zmienić na pojedynczej ofercie (PATCH /api/offers/<uid>). */
export type OfferPatch = Partial<Pick<Offer, "status" | "starred" | "note" | "applied_cv">>;

/** Wynik GET /api/offers/uids – wszystkie oferty pasujące do filtrów (nie tylko bieżąca strona). */
export interface MatchingUids {
  uids: Offer["uid"][];
  total: OffersPage["total"];
}

/** Zmiana wielu ofert naraz (POST /api/offers/bulk): status albo gwiazdka. */
export type BulkUpdate = { uids: Offer["uid"][] } & Partial<Pick<Offer, "status" | "starred">>;
