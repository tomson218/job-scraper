// Backend mock: the user's sections of offers.
import { http, HttpResponse } from 'msw';
import type { Offer } from '@/features/offers/types/offer';
import type { Section, SectionName } from '@/features/sections/types/section';
import { api, db } from '@/test/mockDb';

const sectionWithCount = (s: Omit<Section, 'count'>): Section => ({ ...s, count: db.sectionItems[s.id]?.length ?? 0 });
const isSectionNameTaken = (name: string, exceptId = 0) =>
	db.sections.some(s => s.id !== exceptId && s.name.toLowerCase() === name.toLowerCase());
/** Like db_sections._checked_name: a non-empty name not used by another section (case ignored). */
function sectionNameError(name: string, exceptId = 0): string | null {
	if (!name) return 'give the section a name';
	if (isSectionNameTaken(name, exceptId)) return `a section named "${name}" already exists`;
	return null;
}
const cleanSectionName = (raw: unknown) =>
	String(raw ?? '')
		.replace(/\s+/g, ' ')
		.trim()
		.slice(0, 60);

export const sectionHandlers = [
	http.get(api('/sections'), () => HttpResponse.json({ sections: db.sections.map(sectionWithCount) })),
	http.post(api('/sections'), async ({ request }) => {
		const name = cleanSectionName(((await request.json()) as SectionName).name);
		const error = sectionNameError(name);
		if (error) return HttpResponse.json({ error }, { status: 400 });
		const id = Math.max(0, ...db.sections.map(s => s.id)) + 1;
		db.sections = [...db.sections, { id, name, created_at: '2026-12-16T10:00:00+00:00' }];
		return HttpResponse.json(sectionWithCount(db.sections.at(-1)!), { status: 201 });
	}),
	http.patch(api('/sections/:id'), async ({ params, request }) => {
		const id = Number(params.id);
		const name = cleanSectionName(((await request.json()) as SectionName).name);
		if (!db.sections.some(s => s.id === id))
			return HttpResponse.json({ error: 'no such section' }, { status: 404 });
		const error = sectionNameError(name, id);
		if (error) return HttpResponse.json({ error }, { status: 400 });
		db.sections = db.sections.map(s => (s.id === id ? { ...s, name } : s));
		return HttpResponse.json(sectionWithCount(db.sections.find(s => s.id === id)!));
	}),
	http.delete(api('/sections/:id'), ({ params }) => {
		const id = Number(params.id);
		if (!db.sections.some(s => s.id === id))
			return HttpResponse.json({ error: 'no such section' }, { status: 404 });
		db.sections = db.sections.filter(s => s.id !== id);
		db.sectionItems = Object.fromEntries(Object.entries(db.sectionItems).filter(([k]) => Number(k) !== id));
		return HttpResponse.json({ ok: true });
	}),
	http.post(api('/sections/:id/offers'), async ({ params, request }) => {
		const id = Number(params.id);
		if (!db.sections.some(s => s.id === id))
			return HttpResponse.json({ error: 'no such section' }, { status: 404 });
		const { uids } = (await request.json()) as { uids: Offer['uid'][] };
		const current = db.sectionItems[id] ?? [];
		// like INSERT OR IGNORE: unknown offers, ones already in the section and repeats are skipped
		const added = [...new Set(uids)].filter(u => db.offers.some(o => o.uid === u) && !current.includes(u));
		db.sectionItems[id] = [...current, ...added];
		return HttpResponse.json({ updated: added.length });
	}),
	http.post(api('/sections/:id/offers/remove'), async ({ params, request }) => {
		const id = Number(params.id);
		if (!db.sections.some(s => s.id === id))
			return HttpResponse.json({ error: 'no such section' }, { status: 404 });
		const { uids } = (await request.json()) as { uids: Offer['uid'][] };
		const current = db.sectionItems[id] ?? [];
		db.sectionItems[id] = current.filter(u => !uids.includes(u));
		return HttpResponse.json({ updated: current.length - db.sectionItems[id].length });
	}),
];
