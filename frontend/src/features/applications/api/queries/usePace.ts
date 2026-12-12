// GET /api/applications/pace – what came in and what was done per day / week / month, and today's goal.
import { keepPreviousData, queryOptions, useQuery } from '@tanstack/react-query';
import { applicationKeys } from '@/features/applications/api/keys';
import type { Pace, PacePeriod } from '@/features/applications/types/pace';
import { http } from '@/shared/lib/http/client';

/** how many buckets the report shows */
export const PACE_BUCKETS = 14;

export async function fetchPace(period: PacePeriod, signal?: AbortSignal): Promise<Pace> {
	const response = await http.get<Pace>('/applications/pace', { params: { period, count: PACE_BUCKETS }, signal });
	return response.data;
}

export const paceQueryOptions = (period: PacePeriod) =>
	queryOptions({
		queryKey: applicationKeys.pace(period),
		queryFn: ({ signal }) => fetchPace(period, signal),
		// statuses and stars change in many places – always refetch when the page opens
		staleTime: 0,
	});

export const usePace = (period: PacePeriod) =>
	useQuery({ ...paceQueryOptions(period), placeholderData: keepPreviousData });
