// Metadane panelu (GET /api/meta): słowniki do filtrów, statystyki bazy, historia pobrań.
import type { OfferStatus } from "@/features/offers/types";

/** Wynik jednego portalu w jednym pobraniu. */
export interface SourceStat {
  found?: number;
  new?: number;
  error?: string;
}

export interface Run {
  finished: string;
  stats: Record<string, SourceStat>;
}

export interface Stats {
  by_status: Partial<Record<OfferStatus, number>>;
  by_source: Record<string, number>;
  by_voivodeship: Record<string, number>;
  starred: number;
  total: number;
  dead: number;
  variants: number;
}

export interface SourceInfo {
  key: string;
  name: string;
  enabled: boolean;
}

/** Pary [klucz, etykieta] – lista zachowuje kolejność z backendu. */
export type LabeledKey = [key: string, label: string];

export interface Meta {
  sources: SourceInfo[];
  keywords: string[];
  voivodeships: LabeledKey[];
  my_voivodeships: string[];
  contracts: LabeledKey[];
  cv_profiles: { id: string; name: string }[];
  stats: Stats;
  last_seen_at: string;
  runs: Run[];
}
