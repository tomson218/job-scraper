// POST /api/travel – driving distance and time from home (all offers not computed yet, or the given ones).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { jobKeys } from '@/features/jobs/api/keys';
import { MAX_ALIVE_UIDS } from '@/features/jobs/api/mutations/useStartAlive';
import type { JobStartResult } from '@/features/jobs/types/jobStatus';
import type { Offer } from '@/features/offers/types/offer';
import { http } from '@/shared/lib/http/client';

export async function startTravel(uids?: Offer['uid'][]): Promise<JobStartResult> {
	const body = uids ? { uids: uids.slice(0, MAX_ALIVE_UIDS) } : {};
	const response = await http.post<JobStartResult>('/travel', body);
	return response.data;
}

export function useStartTravel() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: (uids?: Offer['uid'][]) => startTravel(uids),
		onSuccess: ({ started: _started, ...status }) => qc.setQueryData(jobKeys.status, status),
	});
}
