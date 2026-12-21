// POST /api/google/interviews/<id>/accept | dismiss – the user's decision on a suggested interview.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { metaKeys } from '@/features/meta/api/keys';
import { offerKeys } from '@/features/offers/api/keys';
import { googleKeys } from '@/features/google/api/keys';
import type { InterviewSuggestion } from '@/features/google/types/interviewSuggestion';
import type { CalendarSync } from '@/shared/common/calendarSync';
import { http } from '@/shared/lib/http/client';

/** accept: interview_at is the date the user confirmed or corrected; dismiss: no date. */
export interface InterviewDecision {
	id: InterviewSuggestion['id'];
	interview_at?: InterviewSuggestion['interview_at'];
}

export async function decideInterview({ id, interview_at }: InterviewDecision): Promise<CalendarSync> {
	const action = interview_at ? 'accept' : 'dismiss';
	const response = await http.post<CalendarSync>(`/google/interviews/${id}/${action}`, { interview_at });
	return response.data;
}

/** Accepting changes an offer (date + status "interview"), so the offer lists are refetched too. */
export function useDecideInterview() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: decideInterview,
		onSettled: () =>
			Promise.all([
				qc.invalidateQueries({ queryKey: googleKeys.interviews() }),
				qc.invalidateQueries({ queryKey: offerKeys.all }),
				qc.invalidateQueries({ queryKey: metaKeys.all }),
			]),
	});
}
