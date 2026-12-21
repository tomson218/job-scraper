// Google integration fixtures for the backend mock: the connection status and interviews found in Gmail.
import type { GoogleStatus } from '@/features/google/types/googleStatus';
import type { InterviewSuggestion } from '@/features/google/types/interviewSuggestion';

export const makeGoogleStatus = (over: Partial<GoogleStatus> = {}): GoogleStatus => ({
	configured: true,
	connected: false,
	email: '',
	connected_at: '',
	redirect_uri: 'http://127.0.0.1:5055/api/google/callback',
	...over,
});

export const makeSuggestion = (over: Partial<InterviewSuggestion> = {}): InterviewSuggestion => ({
	id: 1,
	uid: 'c',
	title: 'Data Analyst',
	company: 'Gamma',
	interview_at: '2026-12-24T14:30',
	subject: 'Zaproszenie na rozmowę',
	sender: 'hr@gamma.pl',
	snippet: 'Zapraszamy na rozmowę w czwartek o 14:30',
	received_at: '2026-12-21T09:00:00',
	...over,
});

/** The mock's Google state (reset before each test). */
export const makeGoogleState = () => ({
	status: makeGoogleStatus(),
	suggestions: [] as InterviewSuggestion[],
	/** what the next POST /google/interviews/scan finds */
	found: [] as InterviewSuggestion[],
	/** dates of accepted suggestions by id */
	accepted: {} as Record<InterviewSuggestion['id'], InterviewSuggestion['interview_at']>,
	/** the consent link of POST /google/connect */
	consentUrl: 'https://accounts.google.com/o/oauth2/v2/auth?state=x',
	topOffersSent: 0,
});
