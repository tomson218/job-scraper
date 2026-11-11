// Oferta pracy i powiązane typy (GET /api/offers, PATCH /api/offers/<uid>, POST /api/offers/bulk).

export type OfferStatus = "new" | "interesting" | "applied" | "rejected" | "hidden";
/** Zakładki listy: statusy + widoki złożone (nowe od ostatniego przejrzenia, aktywne, ulubione, wszystkie). */
export type Tab = "fresh" | "active" | "starred" | "interesting" | "applied" | "rejected" | "hidden" | "all";
export type Level = "junior" | "mid" | "senior";
export type Alive = "ok" | "dead" | "unknown" | "" | null;

/** Wynik dopasowania oferty do profilu CV (liczony przez backend, gdy podano parametr cv). */
export interface Fit {
  score: number;
  profile_name: string;
  matched: string[];
  missing: string[];
  level?: string | null;
  req_years?: number | null;
}

export interface Offer {
  uid: string;
  source: string;
  url: string;
  title: string;
  company?: string | null;
  location?: string | null;
  remote?: number | boolean | null;
  level?: Level | null;
  salary_text?: string | null;
  salary_month_min?: number | null;
  salary_month_max?: number | null;
  salary_currency?: string | null;
  salary_period?: string | null;
  keywords?: string | null;
  tags?: string | null;
  status: OfferStatus;
  starred: number;
  note?: string | null;
  published_at?: string | null;
  first_seen: string;
  alive?: Alive;
  alive_note?: string | null;
  alive_checked?: string | null;
  also_on?: { source: string; url: string }[];
  variants?: number;
  contracts: string[];
  voivodeships: string[];
  fit: Fit | null;
}

export interface OffersPage {
  offers: Offer[];
  total: number;
}

/** Pola, które można zmienić na pojedynczej ofercie. */
export interface OfferPatch {
  status?: OfferStatus;
  starred?: number;
  note?: string;
}

/** Zmiana wielu ofert naraz. */
export interface BulkUpdate {
  uids: string[];
  status?: OfferStatus;
  starred?: number;
}
