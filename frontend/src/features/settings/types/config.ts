// Ustawienia aplikacji (GET/PUT /api/config) – zapisywane w data/config.json.
import type { CvProfile } from "@/features/cv/types/cvProfile";

export interface SourceConfig {
  enabled: boolean;
  /** tylko do odczytu – nazwy portalu nie da się zmienić z API */
  name?: string;
  /** tylko portale zbierane „z listy linków” (solid.jobs, inhire.io) */
  list_urls?: string[];
  link_pattern?: string;
}

export interface AliveCheckConfig {
  after_scrape?: boolean;
  /** co ile godzin sprawdzać ofertę ponownie (min. 1) */
  hours?: number;
}

export interface Config {
  keywords: string[];
  exclude_keywords: Config["keywords"];
  location: string;
  max_pages: number;
  headless: boolean;
  sources: Record<string, SourceConfig>;
  cv_profiles: CvProfile[];
  my_voivodeships: string[];
  alive_check?: AliveCheckConfig;
}

/** Body PUT /api/config – wszystko opcjonalne, portale częściowo. */
export type ConfigUpdate = Partial<Omit<Config, "sources">> & {
  sources?: Record<string, Partial<SourceConfig>>;
};
