// POST /api/alive – checks whether offers are still online (all "due for a check" or the given ones, max 2000).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { jobKeys } from '@/features/jobs/api/keys';
import type { JobStartResult } from '@/features/jobs/types/jobStatus';
import type { Offer } from '@/features/offers/types/offer';
import { http } from '@/shared/lib/http/client';

export const MAX_ALIVE_UIDS = 2000;

export async function startAlive(uids?: Offer['uid'][]): Promise<JobStartResult> {
	const response = await http.post<JobStartResult>('/alive', uids ? { uids: uids.slice(0, MAX_ALIVE_UIDS) } : {});
	return response.data;
}

export function useStartAlive() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: (uids?: Offer['uid'][]) => startAlive(uids),
		onSuccess: ({ started: _started, ...status }) => qc.setQueryData(jobKeys.status, status),
	});
}
