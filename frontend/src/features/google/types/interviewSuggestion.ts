// Interviews found in Gmail (GET /api/google/interviews) and what accepting one returns.
import type { Offer } from '@/features/offers/types/offer';

export interface InterviewSuggestion {
	id: number;
	uid: Offer['uid'];
	title: Offer['title'];
	company: Offer['company'];
	/** YYYY-MM-DDTHH:MM, only YYYY-MM-DD when the e-mail named no time, '' when it named no date */
	interview_at: string;
	subject: string;
	sender: string;
	snippet: string;
	received_at: string;
}

export interface InterviewSuggestions {
	suggestions: InterviewSuggestion[];
}

/** POST /api/google/interviews/scan */
export interface ScanResult {
	messages: number;
	suggested: number;
}
