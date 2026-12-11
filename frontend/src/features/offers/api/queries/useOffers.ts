// GET /api/offers – one page of offers for the filters.
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { offerKeys } from '@/features/offers/api/keys';
import { toParams } from '@/features/offers/filters/model';
import type { Filters, Paging } from '@/features/offers/types/filters';
import type { OffersPage } from '@/features/offers/types/requests';
import { http } from '@/shared/lib/http/client';

export async function fetchOffers(params: URLSearchParams, signal?: AbortSignal): Promise<OffersPage> {
	const response = await http.get<OffersPage>('/offers', { params, signal });
	return response.data;
}

/** API parameters for a page: filters + limit/offset computed from the page number. */
export const offersPageParams = (filters: Filters, { page, size }: Paging) =>
	toParams(filters, { limit: size, offset: (page - 1) * size });

export function offersQueryOptions(filters: Filters, paging: Paging) {
	const params = offersPageParams(filters, paging);
	return queryOptions({
		queryKey: offerKeys.list(params.toString()),
		queryFn: ({ signal }) => fetchOffers(params, signal),
	});
}

/** A page of offers; on a page / filter change the previous list stays until the new one arrives (no flicker). */
export function useOffers(filters: Filters, paging: Paging) {
	return useQuery({ ...offersQueryOptions(filters, paging), placeholderData: keepPreviousData });
}
