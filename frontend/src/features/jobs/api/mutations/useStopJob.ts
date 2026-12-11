// POST /api/scrape/stop – stops the job after the current request.
import { useMutation } from '@tanstack/react-query';
import type { StopJobResult } from '@/features/jobs/types/requests';
import { http } from '@/shared/lib/http/client';

export async function stopJob(): Promise<StopJobResult> {
	const response = await http.post<StopJobResult>('/scrape/stop');
	return response.data;
}

export const useStopJob = () => useMutation({ mutationFn: () => stopJob() });
