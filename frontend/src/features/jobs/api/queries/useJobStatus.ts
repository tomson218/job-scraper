// GET /api/scrape/status – background job progress and log; polled every 1.2 s while the job is running.
import { queryOptions, useQuery } from '@tanstack/react-query';
import { jobKeys } from '@/features/jobs/api/keys';
import type { JobStatus } from '@/features/jobs/types/jobStatus';
import { http } from '@/shared/lib/http/client';

export const POLL_MS = 1200;

export async function fetchJobStatus(signal?: AbortSignal): Promise<JobStatus> {
	const response = await http.get<JobStatus>('/scrape/status', { signal });
	return response.data;
}

export const jobStatusQueryOptions = () =>
	queryOptions({
		queryKey: jobKeys.status,
		queryFn: ({ signal }) => fetchJobStatus(signal),
		refetchInterval: query => (query.state.data?.running ? POLL_MS : false),
		refetchOnWindowFocus: false,
	});

export const useJobStatus = () => useQuery(jobStatusQueryOptions());
