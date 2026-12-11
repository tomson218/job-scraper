import { useEffect, useRef } from 'react';
import { useJobStatus } from '@/features/jobs/api/queries/useJobStatus';
import type { JobFinishedHandlers } from '@/features/jobs/types/requests';
import type { JobStatus } from '@/features/jobs/types/jobStatus';

/**
 * Calls `onStart` on every read of a running job and `onFinish` once – at the moment
 * the job (scraping / liveness check) finishes.
 */
export function useJobFinished({ onStart, onFinish }: JobFinishedHandlers) {
	const job: JobStatus | undefined = useJobStatus().data;
	const wasRunning = useRef<JobStatus['running']>(false);
	const handlers = useRef<JobFinishedHandlers>({ onStart, onFinish });
	// declared before the effect below, so that one always sees the latest handlers
	useEffect(() => {
		handlers.current = { onStart, onFinish };
	});

	useEffect(() => {
		if (!job) return;
		if (job.running) {
			wasRunning.current = true;
			handlers.current.onStart?.();
		} else if (wasRunning.current) {
			wasRunning.current = false;
			handlers.current.onFinish(job);
		}
	}, [job]);
}

/** How many new offers the scraping brought. */
export const newOffersCount = (s: JobStatus) => Object.values(s.stats ?? {}).reduce((a, x) => a + (x.new ?? 0), 0);
