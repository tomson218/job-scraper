// Metadane panelu (GET /api/meta): słowniki do filtrów, profile CV, statystyki, historia pobrań.
import type { CvProfile } from "@/features/cv/types/cvProfile";
import type { Run, Stats } from "@/features/meta/types/stats";
import type { SourceConfig } from "@/features/settings/types/config";

export interface SourceInfo extends Pick<SourceConfig, "enabled"> {
  key: string;
  name: NonNullable<SourceConfig["name"]>;
}

/** Pary [klucz, etykieta] – lista zachowuje kolejność z backendu. */
export type LabeledKey = [key: string, label: string];

/** Skrócony profil CV (do filtrów i plakietek) – `file` zawsze obecny (null = brak pliku). */
export type CvProfileSummary = Required<Pick<CvProfile, "id" | "name" | "file">>;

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
