// POST /api/scrape – starts scraping new offers (optionally only from the selected job boards).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { jobKeys } from '@/features/jobs/api/keys';
import type { JobStartResult } from '@/features/jobs/types/jobStatus';
import type { StartScrapeBody } from '@/features/jobs/types/requests';
import { http } from '@/shared/lib/http/client';

export async function startScrape(body: StartScrapeBody = {}): Promise<JobStartResult> {
	const response = await http.post<JobStartResult>('/scrape', body);
	return response.data;
}

export function useStartScrape() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: (body?: StartScrapeBody) => startScrape(body),
		// the status from the response goes to the cache – running=true turns on useJobStatus polling
		onSuccess: ({ started: _started, ...status }) => qc.setQueryData(jobKeys.status, status),
	});
}
