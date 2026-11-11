// Formularz ustawień trzyma lokalną kopię („draft”) – tu konwersja config <-> draft.
import { lines } from "@/lib/format";
import type { Config, ConfigUpdate, CvProfile } from "../types";

export interface Draft {
  keywords: string;
  exclude: string;
  pages: number;
  location: string;
  visible: boolean;
  cv: CvProfile[];
  myVoi: string[];
  aliveAfter: boolean;
  aliveHours: number;
  sources: Config["sources"];
}

export const toDraft = (c: Config): Draft => ({
  keywords: c.keywords.join("\n"),
  exclude: (c.exclude_keywords ?? []).join("\n"),
  pages: c.max_pages,
  location: c.location ?? "",
  visible: !c.headless,
  cv: structuredClone(c.cv_profiles ?? []),
  myVoi: c.my_voivodeships ?? [],
  aliveAfter: c.alive_check?.after_scrape !== false,
  aliveHours: c.alive_check?.hours ?? 24,
  sources: structuredClone(c.sources),
});

/** Draft -> body PUT /api/config. */
export function toConfigUpdate(d: Draft): ConfigUpdate {
  const sources = Object.fromEntries(Object.entries(d.sources).map(([k, s]) => [k, {
    enabled: s.enabled,
    ...(s.list_urls ? { list_urls: s.list_urls.map((u) => u.trim()).filter(Boolean), link_pattern: (s.link_pattern ?? "").trim() } : {}),
  }]));
  return {
    keywords: lines(d.keywords), exclude_keywords: lines(d.exclude),
    max_pages: d.pages || 2, location: d.location.trim(), headless: !d.visible, sources,
    cv_profiles: d.cv, my_voivodeships: d.myVoi,
    alive_check: { after_scrape: d.aliveAfter, hours: d.aliveHours || 24 },
  };
}
