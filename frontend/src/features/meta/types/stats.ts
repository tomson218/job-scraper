// Statystyki bazy i historia pobrań (część GET /api/meta).
import type { OfferStatus } from "@/features/offers/types/status";

/** Wynik jednego portalu w jednym pobraniu. */
export interface SourceStat {
  found?: number;
  new?: number;
  error?: string;
}

/** Jedno zakończone pobieranie. */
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
