// Filtry i strona listy w adresie URL: /offers/:tab?q=python&sources=justjoin,pracuj&page=2
// W URL są tylko wartości różne od domyślnych – adres jest krótki, a odświeżenie / link zachowuje widok.
import { DEFAULT_FILTERS } from "@/features/offers/filters/model";
import type { Filters, MaxLevel, Paging, Sort, Tab } from "@/features/offers/types";

export const TABS: readonly Tab[] = ["fresh", "active", "starred", "interesting", "applied", "rejected", "hidden", "all"];
export const PAGE_SIZES = [50, 100, 150, 300] as const;
export const DEFAULT_PAGING: Paging = { page: 1, size: 150 };
const SORTS: readonly Sort[] = ["newest", "seen", "fit", "salary", "company"];

export const isTab = (v: string | undefined): v is Tab => !!v && (TABS as readonly string[]).includes(v);

const list = (v: string | null) => (v ? v.split(",").filter(Boolean) : []);
const int = (v: string | null, fallback: number) => {
  const n = Number.parseInt(v ?? "", 10);
  return Number.isFinite(n) ? n : fallback;
};

/** URL -> filtry (nieznane / błędne wartości -> domyślne). */
export function filtersFromSearch(tab: Tab, sp: URLSearchParams): Filters {
  const d = DEFAULT_FILTERS;
  const maxLevel = int(sp.get("max_level"), d.maxLevel);
  const sort = sp.get("sort") as Sort | null;
  return {
    status: tab,
    q: sp.get("q") ?? d.q,
    sources: list(sp.get("sources")),
    keyword: sp.get("keyword") || d.keyword,
    contracts: list(sp.get("contracts")),
    nob2b: sp.get("nob2b") === "1",
    voi: list(sp.get("voi")),
    voiRemote: sp.get("voi_remote") !== "0",
    maxLevel: ([1, 2, 3].includes(maxLevel) ? maxLevel : d.maxLevel) as MaxLevel,
    levelUnknown: sp.get("level_unknown") !== "0",
    hideDead: sp.get("hide_dead") !== "0",
    cv: sp.get("cv") ?? d.cv,
    minFit: Math.max(0, int(sp.get("min_fit"), d.minFit)),
    remote: sp.get("remote") === "1",
    salary: sp.get("salary") === "1",
    days: Math.max(0, int(sp.get("days"), d.days)),
    sort: sort && SORTS.includes(sort) ? sort : d.sort,
  };
}

export function pagingFromSearch(sp: URLSearchParams): Paging {
  const size = int(sp.get("size"), DEFAULT_PAGING.size);
  return {
    page: Math.max(1, int(sp.get("page"), DEFAULT_PAGING.page)),
    size: (PAGE_SIZES as readonly number[]).includes(size) ? size : DEFAULT_PAGING.size,
  };
}

/** Filtry + strona -> parametry URL (bez zakładki – ta jest w ścieżce). */
export function searchFromFilters(f: Filters, paging: Paging = DEFAULT_PAGING): URLSearchParams {
  const d = DEFAULT_FILTERS;
  const sp = new URLSearchParams();
  const set = (key: string, value: string | number, isDefault: boolean) => { if (!isDefault) sp.set(key, String(value)); };
  set("q", f.q, !f.q);
  set("sources", f.sources.join(","), !f.sources.length);
  set("keyword", f.keyword ?? "", !f.keyword);
  set("contracts", f.contracts.join(","), !f.contracts.length);
  set("nob2b", 1, !f.nob2b);
  set("voi", f.voi.join(","), !f.voi.length);
  set("voi_remote", 0, f.voiRemote === d.voiRemote);
  set("max_level", f.maxLevel, f.maxLevel === d.maxLevel);
  set("level_unknown", 0, f.levelUnknown === d.levelUnknown);
  set("hide_dead", 0, f.hideDead === d.hideDead);
  set("cv", f.cv, !f.cv);
  set("min_fit", f.minFit, !f.minFit);
  set("remote", 1, !f.remote);
  set("salary", 1, !f.salary);
  set("days", f.days, !f.days);
  set("sort", f.sort, f.sort === d.sort);
  set("page", paging.page, paging.page === DEFAULT_PAGING.page);
  set("size", paging.size, paging.size === DEFAULT_PAGING.size);
  return sp;
}

/** Ścieżka widoku listy, np. "/offers/active?q=python&page=2". */
export function offersPath(f: Filters, paging?: Paging): string {
  const qs = searchFromFilters(f, paging).toString();
  return `/offers/${f.status}${qs ? `?${qs}` : ""}`;
}
