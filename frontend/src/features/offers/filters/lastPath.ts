// Ostatnio oglądany widok listy (z filtrami) – link „Oferty” w menu i powrót po pobraniu wracają tutaj.
import type { Tab } from "@/features/offers/types";

const KEY = "jobs.lastOffersPath";
const DEFAULT = "/offers/active";

export function rememberOffersPath(path: string) {
  try {
    sessionStorage.setItem(KEY, path);
  } catch {
    /* tryb prywatny itp. */
  }
}

export function lastOffersPath(): string {
  try {
    return sessionStorage.getItem(KEY) ?? DEFAULT;
  } catch {
    return DEFAULT;
  }
}

/** Ten sam widok (filtry), ale inna zakładka i pierwsza strona – np. „Nowe” po pobraniu ofert. */
export function lastOffersPathFor(tab: Tab): string {
  const url = new URL(lastOffersPath(), "http://x");
  url.searchParams.delete("page");
  const qs = url.searchParams.toString();
  return `/offers/${tab}${qs ? `?${qs}` : ""}`;
}
