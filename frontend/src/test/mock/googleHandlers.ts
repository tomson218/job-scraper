// Backend mock: the Google integration – status, connecting, the top-offers e-mail, interview suggestions.
import { http, HttpResponse } from 'msw';
import { api, db } from '@/test/mockDb';

const notConnected = () =>
	HttpResponse.json({ error: 'Google is not connected – connect it in Settings' }, { status: 400 });

const removeSuggestion = (id: number) => {
	db.google.suggestions = db.google.suggestions.filter(s => s.id !== id);
};

export const googleHandlers = [
	http.get(api('/google/status'), () => HttpResponse.json(db.google.status)),
	http.post(api('/google/connect'), () => HttpResponse.json({ url: db.google.consentUrl })),
	http.delete(api('/google/connection'), () => {
		db.google.status = { ...db.google.status, connected: false, email: '' };
		db.google.suggestions = [];
		return HttpResponse.json({ ok: true });
	}),
	http.post(api('/google/top-offers'), () => {
		if (!db.google.status.connected) return notConnected();
		db.google.topOffersSent += 1;
		return HttpResponse.json({ sent: true, offers: 3, to: db.google.status.email });
	}),
	http.get(api('/google/interviews'), () => HttpResponse.json({ suggestions: db.google.suggestions })),
	http.post(api('/google/interviews/scan'), () => {
		db.google.suggestions = [...db.google.suggestions, ...db.google.found];
		return HttpResponse.json({ messages: 5, suggested: db.google.found.length });
	}),
	http.post(api('/google/interviews/:id/accept'), async ({ params, request }) => {
		const { interview_at } = (await request.json()) as { interview_at: string };
		db.google.accepted[Number(params.id)] = interview_at;
		removeSuggestion(Number(params.id));
		return HttpResponse.json({ ok: true, ...(db.google.status.connected ? { calendar: 'created' } : {}) });
	}),
	http.post(api('/google/interviews/:id/dismiss'), ({ params }) => {
		removeSuggestion(Number(params.id));
		return HttpResponse.json({ ok: true });
	}),
];
