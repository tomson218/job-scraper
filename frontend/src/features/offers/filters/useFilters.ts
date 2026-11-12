// Stan filtrów i strony listy trzymany w URL (React Router) – przetrwa odświeżenie, działa „wstecz” i linki.
import { useCallback, useMemo } from "react";
import { useParams, useSearchParams } from "react-router";
import { DEFAULT_FILTERS, normalize } from "@/features/offers/filters/model";
import { filtersFromSearch, isTab, pagingFromSearch, searchFromFilters } from "@/features/offers/filters/url";
import type { Filters, FiltersUpdate, Paging, PagingUpdate } from "@/features/offers/types";

export function useFilters() {
  const { tab } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const status = isTab(tab) ? tab : DEFAULT_FILTERS.status;

  const filters = useMemo<Filters>(() => filtersFromSearch(status, searchParams), [status, searchParams]);
  const paging = useMemo<Paging>(() => pagingFromSearch(searchParams), [searchParams]);

  /** Zmiana filtrów wraca na stronę 1 (replace – wpisywanie w wyszukiwarkę nie zaśmieca historii). */
  const update = useCallback<FiltersUpdate>((patch) => {
    setSearchParams((sp) => {
      const prev = filtersFromSearch(status, sp);
      const next = normalize({ ...prev, ...patch }, prev);
      return searchFromFilters(next, { ...pagingFromSearch(sp), page: 1 });
    }, { replace: true });
  }, [status, setSearchParams]);

  /** Czyści filtry, ale zostawia CV, sortowanie, ukrywanie nieaktualnych i rozmiar strony. */
  const clear = useCallback(() => {
    setSearchParams((sp) => {
      const prev = filtersFromSearch(status, sp);
      const next: Filters = { ...DEFAULT_FILTERS, status, cv: prev.cv, sort: prev.sort, hideDead: prev.hideDead, voiRemote: prev.voiRemote };
      return searchFromFilters(next, { page: 1, size: pagingFromSearch(sp).size });
    }, { replace: true });
  }, [status, setSearchParams]);

  /** Zmiana strony to nowy wpis w historii – „wstecz” wraca na poprzednią stronę. */
  const setPaging = useCallback<PagingUpdate>((patch) => {
    setSearchParams((sp) => {
      const current = pagingFromSearch(sp);
      const next = { ...current, ...patch, ...(patch.size && patch.size !== current.size ? { page: 1 } : {}) };
      return searchFromFilters(filtersFromSearch(status, sp), next);
    });
  }, [status, setSearchParams]);

  return { filters, paging, update, clear, setPaging };
}
