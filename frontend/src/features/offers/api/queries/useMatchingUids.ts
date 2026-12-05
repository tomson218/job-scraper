// GET /api/offers/uids – the ids of ALL offers matching the filters ("select all matching").
import { useCallback } from 'react';
import { queryOptions, useQueryClient } from '@tanstack/react-query';
import { offerKeys } from '@/features/offers/api/keys';
import { toParams } from '@/features/offers/filters/model';
import type { Filters } from '@/features/offers/types/filters';
import type { MatchingUids } from '@/features/offers/types/requests';
import { http } from '@/shared/lib/http/client';

export async function fetchMatchingUids(params: URLSearchParams, signal?: AbortSignal): Promise<MatchingUids> {
	const response = await http.get<MatchingUids>('/offers/uids', { params, signal });
	return response.data;
}

export function matchingUidsQueryOptions(filters: Filters) {
	const params = toParams(filters);
	return queryOptions({
		queryKey: offerKeys.matchingUids(params.toString()),
		queryFn: ({ signal }) => fetchMatchingUids(params, signal),
		staleTime: 0, // always a fresh list – offers may have changed status
	});
}

/** Fetching on demand (after a click), through the QueryClient – with the same cache and error handling as the rest. */
export function useFetchMatchingUids() {
	const qc = useQueryClient();
	return useCallback((filters: Filters) => qc.fetchQuery(matchingUidsQueryOptions(filters)), [qc]);
}
