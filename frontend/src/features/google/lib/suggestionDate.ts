// The date shown in a suggested interview's field (an <input type="datetime-local"> value).
import type { InterviewSuggestion } from '@/features/google/types/interviewSuggestion';

/** when the e-mail named a day but no time – the user corrects it before accepting */
export const DEFAULT_TIME = '09:00';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

export const isDateOnly = (value: string) => DATE_ONLY.test(value);

/** "2026-12-24T14:30" as it is, "2026-12-24" with the default time, "" stays empty (the user types the date). */
export function initialDateTime(s: Pick<InterviewSuggestion, 'interview_at'>): string {
	return isDateOnly(s.interview_at) ? `${s.interview_at}T${DEFAULT_TIME}` : s.interview_at;
}
