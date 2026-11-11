// Ustawienia aplikacji (GET/PUT /api/config) – zapisywane w config.json.
import type { Level } from "@/features/offers/types";

export interface CvProfile {
  id: string;
  name: string;
  roles: string[];
  skills: string[];
  years: number;
  level: Level;
}

export interface SourceConfig {
  enabled: boolean;
  name?: string;
  /** tylko portale zbierane „z listy linków” (solid.jobs, inhire.io) */
  list_urls?: string[];
  link_pattern?: string;
}

export interface AliveCheckConfig {
  after_scrape?: boolean;
  hours?: number;
}

export interface Config {
  keywords: string[];
  exclude_keywords: string[];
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
