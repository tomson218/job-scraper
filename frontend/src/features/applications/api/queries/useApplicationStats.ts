// GET /api/applications/stats
import { queryOptions, useQuery } from '@tanstack/react-query';
import { applicationKeys } from '@/features/applications/api/keys';
import type { ApplicationStats } from '@/features/applications/types/applicationStats';
import { http } from '@/shared/lib/http/client';

export async function fetchApplicationStats(signal?: AbortSignal): Promise<ApplicationStats> {
	const response = await http.get<ApplicationStats>('/applications/stats', { signal });
	return response.data;
}

export const applicationStatsQueryOptions = () =>
	queryOptions({
		queryKey: applicationKeys.stats(),
		queryFn: ({ signal }) => fetchApplicationStats(signal),
		// statuses change in many places – always refetch when the page opens
		staleTime: 0,
	});

export const useApplicationStats = () => useQuery(applicationStatsQueryOptions());
