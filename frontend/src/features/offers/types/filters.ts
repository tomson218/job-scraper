// Filtry listy ofert (stan w useFilters, zamieniany na parametry URL w filters/model.ts).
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
  cv: string;
  minFit: number;
  remote: boolean;
  salary: boolean;
  days: number;
  sort: Sort;
}
