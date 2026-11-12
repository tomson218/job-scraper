// Filtry listy ofert – stan trzymany w adresie URL (/offers/:tab?q=...&page=2), patrz filters/url.ts.
import type { CvProfile } from "@/features/cv/types/cvProfile";
import type { Tab } from "@/features/offers/types/status";

export type Sort = "newest" | "seen" | "fit" | "salary" | "company";

/** Suwak „Poziom do”: 1 = junior/staż, 2 = mid, 3 = wszystkie. */
export type MaxLevel = 1 | 2 | 3;

export interface Filters {
  status: Tab;
  q: string;
  sources: string[];
  keyword: string | null;
  contracts: string[];
  nob2b: boolean;
  voi: string[];
  voiRemote: boolean;
  maxLevel: MaxLevel;
  levelUnknown: boolean;
  hideDead: boolean;
  /** "" = bez dopasowania, "best" = najlepszy profil, albo id profilu CV */
  cv: "" | "best" | CvProfile["id"];
  minFit: number;
  remote: boolean;
  salary: boolean;
  days: number;
  sort: Sort;
}

/** Stronicowanie listy (też w URL: ?page=2&size=150). */
export interface Paging {
  /** od 1 */
  page: number;
  size: number;
}
