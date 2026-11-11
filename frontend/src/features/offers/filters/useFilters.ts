// Stan filtrów w React + zapamiętywanie części z nich w localStorage.
import { useCallback, useEffect, useState } from "react";
import { DEFAULT_FILTERS, normalize } from "@/features/offers/filters/model";
import type { Filters } from "@/features/offers/types";

/** Te ustawienia przetrwają przeładowanie strony (localStorage). */
const PERSISTED = ["status", "nob2b", "voi", "voiRemote", "maxLevel", "levelUnknown", "hideDead", "cv", "minFit", "sort"] as const;
const STORAGE_KEY = "jobs.filters";

function loadFilters(): Filters {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}");
    const picked = Object.fromEntries(PERSISTED.filter((k) => k in saved).map((k) => [k, saved[k]]));
    return { ...DEFAULT_FILTERS, ...picked };
  } catch {
    return DEFAULT_FILTERS;
  }
}

export function useFilters() {
  const [filters, setFilters] = useState<Filters>(loadFilters);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(PERSISTED.map((k) => [k, filters[k]]))));
    } catch {
      /* tryb prywatny itp. */
    }
  }, [filters]);

  const update = useCallback((patch: Partial<Filters>) => setFilters((f) => normalize({ ...f, ...patch }, f)), []);
  const clear = useCallback(
    () => setFilters((f) => ({ ...DEFAULT_FILTERS, status: f.status, cv: f.cv, sort: f.sort, hideDead: f.hideDead, voiRemote: f.voiRemote })),
    [],
  );
  return { filters, update, clear };
}
