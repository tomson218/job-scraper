// Model filtrów listy ofert: typy, wartości domyślne, parametry URL dla API, przynależność do zakładki.
import type { Offer, Tab } from "../types";

export type Sort = "newest" | "seen" | "fit" | "salary" | "company";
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
  cv: string; // "" | "best" | id profilu
  minFit: number;
  remote: boolean;
  salary: boolean;
  days: number;
  sort: Sort;
}

export const DEFAULT_FILTERS: Filters = {
  status: "active", q: "", sources: [], keyword: null, contracts: [], nob2b: false,
  voi: [], voiRemote: true, maxLevel: 3, levelUnknown: true, hideDead: true,
  cv: "", minFit: 0, remote: false, salary: false, days: 0, sort: "newest",
};

/** Sortowanie po dopasowaniu wymaga wybranego CV i odwrotnie – trzymamy to spójnie. */
export function normalize(next: Filters, prev: Filters): Filters {
  if (next.cv !== prev.cv) {
    if (next.cv && next.sort === "newest") next.sort = "fit";
    if (!next.cv && next.sort === "fit") next.sort = "newest";
  } else if (next.sort !== prev.sort && next.sort === "fit" && !next.cv) {
    next.cv = "best";
  }
  return next;
}

/** Parametry zapytania GET /api/offers i /api/export.xlsx. */
export function toParams(f: Filters, extra: Record<string, string | number> = {}): URLSearchParams {
  const p = new URLSearchParams();
  p.set("status", f.status);
  if (f.q) p.set("q", f.q);
  if (f.sources.length) p.set("sources", f.sources.join(","));
  if (f.keyword) p.set("keyword", f.keyword);
  if (f.contracts.length) p.set("contracts", f.contracts.join(","));
  if (f.nob2b) p.set("nob2b", "1");
  if (f.voi.length) {
    p.set("voi", f.voi.join(","));
    if (f.voiRemote) p.set("voi_remote", "1");
  }
  if (f.maxLevel < 3) p.set("max_level", String(f.maxLevel));
  if (!f.levelUnknown) p.set("level_unknown", "0");
  if (f.hideDead) p.set("hide_dead", "1");
  if (f.cv) p.set("cv", f.cv);
  if (f.cv && f.minFit) p.set("min_fit", String(f.minFit));
  if (f.remote) p.set("remote", "1");
  if (f.salary) p.set("salary", "1");
  if (f.days) p.set("days", String(f.days));
  p.set("sort", f.sort === "fit" && !f.cv ? "newest" : f.sort);
  for (const [k, v] of Object.entries(extra)) p.set(k, String(v));
  return p;
}

/** Czy oferta (po zmianie statusu) nadal należy do bieżącej zakładki. */
export function fitsTab(o: Offer, f: Filters): boolean {
  if (f.hideDead && o.alive === "dead") return false;
  switch (f.status) {
    case "all": return true;
    case "active": return !["rejected", "hidden"].includes(o.status);
    case "fresh": return o.status === "new";
    case "starred": return !!o.starred;
    default: return o.status === f.status;
  }
}
