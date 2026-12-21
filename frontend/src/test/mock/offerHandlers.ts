// Backend mock: the offer list, changing offers, the saved page text and the application timeline.
import { http, HttpResponse } from 'msw';
import type { BulkUpdate, FollowupAction, OfferEdit, OfferPatch } from '@/features/offers/types/requests';
import type { Offer } from '@/features/offers/types/offer';
import { withState } from '@/features/offers/lib/offerState';
import { api, db } from '@/test/mockDb';
import { chosenSkills, matching, sorted, withSectionsAndHits } from '@/test/mock/offerQuery';

/** Like db.append_note: a new line at the end of the note, offers that already have the text are skipped. */
function appendNote(uids: Offer['uid'][], text: string) {
	const line = text.trim();
	if (!line) return HttpResponse.json({ error: 'give the note text' }, { status: 400 });
	const hasLine = (o: Offer) => (o.note ?? '').toLowerCase().includes(line.toLowerCase());
	const hit = db.offers.filter(o => uids.includes(o.uid) && !hasLine(o));
	hit.forEach(o =>
		Object.assign(o, {
			note: o.note
				? `${o.note}
${line}`
				: line,
		}),
	);
	return HttpResponse.json({ updated: hit.length });
}

export const offerHandlers = [
	http.get(api('/offers'), ({ request }) => {
		const sp = new URL(request.url).searchParams;
		const rows = sorted(matching(sp), sp.get('sort'));
		const offset = Number(sp.get('offset') ?? 0),
			limit = Number(sp.get('limit') ?? 200);
		const page = rows.slice(offset, offset + limit).map(o => withSectionsAndHits(o, chosenSkills(sp)));
		return HttpResponse.json({ offers: page, total: rows.length });
	}),
	http.get(api('/offers/uids'), ({ request }) => {
		const rows = matching(new URL(request.url).searchParams);
		return HttpResponse.json({ uids: rows.map(o => o.uid), total: rows.length });
	}),
	http.patch(api('/offers/:uid'), async ({ params, request }) => {
		const o = db.offers.find(x => x.uid === params.uid);
		if (!o) return HttpResponse.json({ ok: false });
		Object.assign(o, withState(o, (await request.json()) as OfferPatch));
		return HttpResponse.json({ ok: true, ...db.calendarSync });
	}),
	http.patch(api('/admin/offers/:uid'), async ({ params, request }) => {
		if (db.user?.role !== 'admin')
			return HttpResponse.json({ error: 'only an admin can change the shared offers' }, { status: 403 });
		const o = db.offers.find(x => x.uid === params.uid);
		if (!o) return HttpResponse.json({ error: 'no such offer' }, { status: 404 });
		const changed = (await request.json()) as OfferEdit;
		Object.assign(o, changed);
		return HttpResponse.json({ ok: true, changed });
	}),
	http.post(api('/offers/bulk'), async ({ request }) => {
		const body = (await request.json()) as BulkUpdate;
		if (body.note_append !== undefined) return appendNote(body.uids, body.note_append);
		if (body.status === undefined && body.starred === undefined)
			return HttpResponse.json({ error: 'give status, starred or note_append' }, { status: 400 });
		const hit = db.offers.filter(o => body.uids.includes(o.uid));
		hit.forEach(o =>
			Object.assign(
				o,
				withState(o, {
					...(body.status ? { status: body.status } : {}),
					...(body.starred != null ? { starred: body.starred } : {}),
				}),
			),
		);
		return HttpResponse.json({ updated: hit.length });
	}),
	http.post(api('/offers/:uid/followup'), async ({ params, request }) => {
		const o = db.offers.find(x => x.uid === params.uid);
		if (!o) return HttpResponse.json({ error: 'no such offer' }, { status: 404 });
		const { action } = (await request.json()) as { action: FollowupAction };
		const next: Record<FollowupAction, Partial<Offer>> = {
			reminded: { followup_due: null, note: `${o.note ?? ''}\nreminder sent`.trim() },
			replied: { followup_due: null, note: `${o.note ?? ''}\nthe company replied`.trim() },
			declined: { status: 'rejected', followup_due: null, note: `${o.note ?? ''}\ndeclined`.trim() },
			interview: { status: 'interview', followup_due: null },
		};
		Object.assign(o, next[action]);
		return HttpResponse.json({ ok: true });
	}),
	http.post(api('/seen'), () => {
		db.lastSeenAt = new Date().toISOString();
		return HttpResponse.json({ last_seen_at: db.lastSeenAt });
	}),
	http.get(api('/offers/:uid/history'), ({ params }) =>
		HttpResponse.json({ events: db.offerHistory[String(params.uid)] ?? [] }),
	),
	http.get(api('/offers/:uid/text'), ({ params }) => {
		const saved = db.offerTexts[String(params.uid)];
		return saved
			? HttpResponse.json(saved)
			: HttpResponse.json({ error: 'the text of this offer has not been saved yet' }, { status: 404 });
	}),
];
