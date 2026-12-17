// List filter and page state kept in the URL (React Router) – survives a reload, "back" and links work.
import { useCallback, useMemo } from 'react';
import { useParams, useSearchParams } from 'react-router';
import { DEFAULT_FILTERS, normalize } from '@/features/offers/filters/model';
import { filtersFromSearch, isTab, pagingFromSearch, searchFromFilters } from '@/features/offers/filters/url';
import type { Filters, Paging } from '@/features/offers/types/filters';
import type { FiltersUpdate, PagingUpdate } from '@/features/offers/types/ui';

export function useFilters() {
	const { tab } = useParams();
	const [searchParams, setSearchParams] = useSearchParams();
	const status = isTab(tab) ? tab : DEFAULT_FILTERS.status;

	const filters = useMemo<Filters>(() => filtersFromSearch(status, searchParams), [status, searchParams]);
	const paging = useMemo<Paging>(() => pagingFromSearch(searchParams), [searchParams]);

	/** A filter change goes back to page 1 (replace – typing in the search box does not clutter the history). */
	const update = useCallback<FiltersUpdate>(
		patch => {
			setSearchParams(
				sp => {
					const prev = filtersFromSearch(status, sp);
					const next = normalize({ ...prev, ...patch }, prev);
					return searchFromFilters(next, { ...pagingFromSearch(sp), page: 1 });
				},
				{ replace: true },
			);
		},
		[status, setSearchParams],
	);

	/** Clears the filters but keeps the CV, sorting, hiding dead offers, the section and the page size. */
	const clear = useCallback(() => {
		setSearchParams(
			sp => {
				const prev = filtersFromSearch(status, sp);
				const next: Filters = {
					...DEFAULT_FILTERS,
					status,
					cv: prev.cv,
					sort: prev.sort,
					hideDead: prev.hideDead,
					voiRemote: prev.voiRemote,
					section: prev.section,
				};
				return searchFromFilters(next, { page: 1, size: pagingFromSearch(sp).size });
			},
			{ replace: true },
		);
	}, [status, setSearchParams]);

	/** A page change is a new history entry – "back" returns to the previous page. */
	const setPaging = useCallback<PagingUpdate>(
		patch => {
			setSearchParams(sp => {
				const current = pagingFromSearch(sp);
				const next = {
					...current,
					...patch,
					...(patch.size && patch.size !== current.size ? { page: 1 } : {}),
				};
				return searchFromFilters(filtersFromSearch(status, sp), next);
			});
		},
		[status, setSearchParams],
	);

	return { filters, paging, update, clear, setPaging };
}
