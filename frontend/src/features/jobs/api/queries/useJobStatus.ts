// GET /api/scrape/status – postęp i log zadania w tle; odpytywany co 1,2 s, dopóki zadanie trwa.
import { queryOptions, useQuery } from "@tanstack/react-query";
import { jobKeys } from "@/features/jobs/api/keys";
import type { JobStatus } from "@/features/jobs/types";
import { http } from "@/shared/lib/http";

export const POLL_MS = 1200;

export function fetchJobStatus(signal?: AbortSignal): Promise<JobStatus> {
  return http.get<JobStatus>("/scrape/status", { signal }).then((r) => r.data);
}

export const jobStatusQueryOptions = () =>
  queryOptions({
    queryKey: jobKeys.status,
    queryFn: ({ signal }) => fetchJobStatus(signal),
    refetchInterval: (q) => (q.state.data?.running ? POLL_MS : false),
    refetchOnWindowFocus: false,
  });

export const useJobStatus = () => useQuery(jobStatusQueryOptions());
