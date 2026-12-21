// GET /api/google/interviews – interviews found in Gmail, waiting for the user's decision.
import { useQuery } from '@tanstack/react-query';
import { googleKeys } from '@/features/google/api/keys';
import type { InterviewSuggestions } from '@/features/google/types/interviewSuggestion';
import { http } from '@/shared/lib/http/client';

export async function fetchInterviewSuggestions(signal?: AbortSignal): Promise<InterviewSuggestions> {
	const response = await http.get<InterviewSuggestions>('/google/interviews', { signal });
	return response.data;
}

/** Only asked for when Google is connected. */
export const useInterviewSuggestions = (enabled: boolean) =>
	useQuery({
		queryKey: googleKeys.interviews(),
		queryFn: ({ signal }) => fetchInterviewSuggestions(signal),
		enabled,
	});
