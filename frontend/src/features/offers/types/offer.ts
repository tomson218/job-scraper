// Oferta pracy zwracana przez GET /api/offers.
import type { CvMatch, Fit } from "@/features/offers/types/fit";
import type { OfferStatus } from "@/features/offers/types/status";

export type Level = "junior" | "mid" | "senior";

/** Wynik sprawdzania, czy oferta nadal wisi na portalu (null = nie sprawdzano). */
export type Alive = "ok" | "dead" | "unknown" | "" | null;

/** Ta sama oferta na innym portalu. */
export interface OfferElsewhere {
  source: string;
  url: string;
}

export interface Offer {
  uid: string;
  /** klucz portalu (np. "justjoin") */
  source: OfferElsewhere["source"];
  url: OfferElsewhere["url"];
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
  /** pasujące frazy, rozdzielone ", " */
  keywords?: string | null;
  /** technologie, rozdzielone ", " */
  tags?: string | null;
  status: OfferStatus;
  starred: number;
  note?: string | null;
  published_at?: string | null;
  first_seen: string;
  alive?: Alive;
  alive_note?: string | null;
  alive_checked?: string | null;
  also_on?: OfferElsewhere[];
  variants?: number;
  contracts: string[];
  voivodeships: string[];
  fit: Fit | null;
  /** wszystkie profile CV od najlepiej pasującego (pusta lista, gdy nie ma profili) */
  cv_ranking?: CvMatch[];
  /** id profilu CV, z którym aplikowano */
  applied_cv?: CvMatch["profile"] | null;
}
