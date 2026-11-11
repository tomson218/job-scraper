// Oferta pracy zwracana przez GET /api/offers.
import type { CvMatch, Fit } from "@/features/offers/types/fit";
import type { OfferStatus } from "@/features/offers/types/status";

export type Level = "junior" | "mid" | "senior";

/** Wynik sprawdzania, czy oferta nadal wisi na portalu (null = nie sprawdzano). */
export type Alive = "ok" | "dead" | "unknown" | "" | null;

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
  /** wszystkie profile CV od najlepiej pasującego (pusta lista, gdy nie ma profili) */
  cv_ranking?: CvMatch[];
  /** id profilu CV, z którym aplikowano */
  applied_cv?: string | null;
}
