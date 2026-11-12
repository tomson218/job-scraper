// Kształty zapytań i odpowiedzi API ofert – pola biorą typy z `Offer` / `Meta`, żeby nie kopiować definicji.
import type { Meta } from "@/features/meta/types/meta";
import type { Paging } from "@/features/offers/types/filters";
import type { Offer } from "@/features/offers/types/offer";

export interface OffersPage {
  offers: Offer[];
  /** liczba WSZYSTKICH ofert pasujących do filtrów (do liczenia stron) */
  total: number;
}

/** Okno wyników dla API (?limit=&offset=) – wyliczane z numeru i rozmiaru strony. */
export interface PageWindow {
  limit: Paging["size"];
  /** ile pasujących ofert pominąć: (strona − 1) × rozmiar */
  offset: OffersPage["total"];
}

/** Pola, które można zmienić na pojedynczej ofercie (PATCH /api/offers/<uid>). */
export type OfferPatch = Partial<Pick<Offer, "status" | "starred" | "note" | "applied_cv">>;

/** Odpowiedź PATCH /api/offers/<uid> – `ok` = false, gdy nie ma oferty o tym uid. */
export interface PatchOfferResult {
  ok: boolean;
}

/** Wynik GET /api/offers/uids – wszystkie oferty pasujące do filtrów (nie tylko bieżąca strona). */
export interface MatchingUids {
  uids: Offer["uid"][];
  total: OffersPage["total"];
}

/** Zmiana wielu ofert naraz (POST /api/offers/bulk): status albo gwiazdka. */
export type BulkUpdate = { uids: MatchingUids["uids"] } & Partial<Pick<Offer, "status" | "starred">>;

/** Odpowiedź POST /api/offers/bulk – ile ofert zmieniono. */
export interface BulkUpdateResult {
  updated: OffersPage["total"];
}

/** Odpowiedź POST /api/seen. */
export interface MarkSeenResult {
  last_seen_at: Meta["last_seen_at"];
}
