// POST /api/scrape/stop – stops the job after the current request.
import { useMutation } from '@tanstack/react-query';
import type { StopJobResult } from '@/features/jobs/types/requests';
import { http } from '@/shared/lib/http/client';

export function stopJob(): Promise<StopJobResult> {
	return http.post<StopJobResult>('/scrape/stop').then(r => r.data);
}

export const useStopJob = () => useMutation({ mutationFn: () => stopJob() });
