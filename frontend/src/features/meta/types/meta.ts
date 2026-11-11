// Metadane panelu (GET /api/meta): słowniki do filtrów, profile CV, statystyki, historia pobrań.
import type { Run, Stats } from "@/features/meta/types/stats";
import type { CvFileInfo } from "@/features/settings/types/cvProfile";

export interface SourceInfo {
  key: string;
  name: string;
  enabled: boolean;
}

/** Pary [klucz, etykieta] – lista zachowuje kolejność z backendu. */
export type LabeledKey = [key: string, label: string];

/** Skrócony profil CV (do filtrów i plakietek). */
export interface CvProfileSummary {
  id: string;
  name: string;
  file: CvFileInfo | null;
}

export interface Meta {
  sources: SourceInfo[];
  keywords: string[];
  voivodeships: LabeledKey[];
  my_voivodeships: string[];
  contracts: LabeledKey[];
  cv_profiles: CvProfileSummary[];
  stats: Stats;
  last_seen_at: string;
  runs: Run[];
}
