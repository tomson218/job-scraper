// Backend mock (MSW) – behaves like the real API (filters, paginates, remembers changes),
// so tests check the RESULT (TanStack Query data, cache, what is on screen), not raw HTTP requests.
// A single test can override the behaviour (e.g. a server error) with server.use(...).
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import type { Pace } from '@/features/applications/types/pace';
import type { Credentials } from '@/features/auth/types/credentials';
import type { User } from '@/features/auth/types/user';
import type { CvFileInfo, CvProfile } from '@/features/cv/types/cvProfile';
import type { CvDetailsField } from '@/features/cv/types/cvDetails';
import type { TailoredCvRequest } from '@/features/cv/types/tailoredCv';
import type { Salaries } from '@/features/market/types/salaries';
import type { JobStatus } from '@/features/jobs/types/jobStatus';
import type { BulkUpdate, FollowupAction, OfferEdit, OfferPatch } from '@/features/offers/types/requests';
import type { OfferEvent } from '@/features/offers/types/history';
import type { Offer } from '@/features/offers/types/offer';
import type { OfferText } from '@/features/offers/types/offerText';
import type { Config, ConfigUpdate } from '@/features/settings/types/config';
import type { Section, SectionName } from '@/features/sections/types/section';
import {
	idleJob,
	makeApplicationStats,
	makePace,
	makeConfig,
	makeMeta,
	makeOffer,
	makeSkillGaps,
	makeTailoredCvPreview,
	makeUser,
	TEST_PASSWORD,
} from '@/test/fixtures';

/** API path matching VITE_API_BASE_URL from .env (jsdom: http://localhost:3000). */
export const api = (path: string) => `${import.meta.env.VITE_API_BASE_URL}${path}`;

/** Backend mock state – tests can prepare it before rendering (e.g. 320 offers). */
export const db = {
	offers: [] as Offer[],
	/** saved offer page texts by uid (GET /offers/:uid/text) */
	offerTexts: {} as Record<string, OfferText>,
	/** application timelines by uid (GET /offers/:uid/history) */
	offerHistory: {} as Record<string, OfferEvent[]>,
	applicationStats: makeApplicationStats(),
	pace: makePace(),
	/** uids sent by the last POST /alive (undefined = all offers due for a check) */
	lastAliveUids: undefined as string[] | undefined,
	salaries: { rows: [], groups: 0, min_offers: 5 } as Salaries,
	/** GET /market/skills response and the parameters of the last request */
	skillGaps: makeSkillGaps(),
	lastMarketParams: '',
	config: makeConfig(),
	cvFiles: {} as Record<CvProfile['id'], CvFileInfo>,
	/** GET /cv/tailor/:uid (missing_details is computed from config.cv_details) and the last POST body */
	tailorPreview: makeTailoredCvPreview(),
	lastTailorRequest: undefined as TailoredCvRequest | undefined,
	lastSeenAt: '',
	job: idleJob as JobStatus,
	/** logged-in user (null = a guest – the panel sends them to /login) */
	user: makeUser() as User | null,
	/** registered accounts: e-mail -> password */
	accounts: {} as Record<string, string>,
	/** the user's sections and the uids in each (GET /sections, the `section` filter) */
	sections: [] as Omit<Section, 'count'>[],
	sectionItems: {} as Record<Section['id'], Offer['uid'][]>,
};

export function resetDb() {
	db.offers = [
		makeOffer({ uid: 'a', title: 'Junior SQL Developer', company: 'Alfa', status: 'new' }),
		makeOffer({
			uid: 'b',
			title: 'Python Developer',
			company: 'Beta',
			status: 'new',
			starred: 1,
			source: 'pracuj',
			remote: 1,
		}),
		makeOffer({
			uid: 'c',
			title: 'Data Analyst',
			company: 'Gamma',
			status: 'interesting',
			salary_month_min: 10000,
			salary_month_max: 14000,
			salary_currency: 'PLN',
			salary_period: 'month',
			cv_ranking: [
				{
					profile: 'cv1',
					profile_name: 'Data',
					score: 82,
					matched: ['SQL', 'Python'],
					missing: ['Power BI'],
					has_file: true,
				},
				{
					profile: 'cv2',
					profile_name: 'Web',
					score: 31,
					matched: [],
					missing: ['SQL', 'Python'],
					has_file: false,
				},
			],
		}),
	];
	db.config = makeConfig();
	db.offerTexts = {};
	db.offerHistory = {};
	db.salaries = { rows: [], groups: 0, min_offers: 5 };
	db.applicationStats = makeApplicationStats();
	db.pace = makePace();
	db.lastAliveUids = undefined;
	db.skillGaps = makeSkillGaps();
	db.lastMarketParams = '';
	db.cvFiles = {};
	db.tailorPreview = makeTailoredCvPreview();
	db.lastTailorRequest = undefined;
	db.lastSeenAt = '';
	db.job = { ...idleJob };
	db.user = makeUser();
	db.accounts = { [makeUser().email]: TEST_PASSWORD };
	db.sections = [];
	db.sectionItems = {};
}

// ------------------------------------------------------------------ logic as in the backend (simplified)

const SKILLS = ['Python', 'SQL', 'Power BI', 'Docker', 'React', 'TypeScript'];
/** Skill recognition in text (like scraper/skills.py, only a small dictionary). */
export const extractSkills = (text: string) => SKILLS.filter(s => text.toLowerCase().includes(s.toLowerCase()));

/** Whether the offer belongs to the tab (like the status filter in the backend). */
function matchesTab(o: Offer, tab: string): boolean {
	if (tab === 'all') return true;
	if (tab === 'active') return !isClosed(o);
	if (tab === 'fresh') return o.status === 'new' && (!db.lastSeenAt || o.first_seen > db.lastSeenAt);
	if (tab === 'starred') return !!o.starred;
	if (tab === 'remote') return isRemoteFromPoland(o) && !isClosed(o);
	return o.status === tab;
}

function matching(sp: URLSearchParams): Offer[] {
	const status = sp.get('status') ?? 'active';
	const searchText = (sp.get('q') ?? '').toLowerCase();
	const sources = (sp.get('sources') ?? '').split(',').filter(Boolean);
	return db.offers.filter(
		o =>
			matchesTab(o, status) &&
			(!searchText || `${o.title} ${o.company}`.toLowerCase().includes(searchText)) &&
			(!sources.length || sources.includes(o.source)) &&
			(sp.get('remote') !== '1' || !!o.remote) &&
			(sp.get('salary') !== '1' || !!o.salary_month_min) &&
			matchesGroup(o, sp.get('group')) &&
			matchesEmployment(o, sp.get('employment')) &&
			matchesEnglish(o, sp.get('english')) &&
			isWithinKm(o, Number(sp.get('max_km') ?? 0)) &&
			(sp.get('followup') !== '1' || o.followup_due != null) &&
			(sp.get('hide_applied') !== '1' || !isAppliedTo(o)) &&
			matchesReviewed(o, sp.get('reviewed')) &&
			matchesSection(o, Number(sp.get('section') ?? 0)) &&
			hasEnoughSkills(o, chosenSkills(sp), Number(sp.get('min_skills') ?? 1)),
	);
}

/** section=<id>: only the offers of that section (an unknown id matches nothing); 0 = any. */
const matchesSection = (o: Offer, section: number) => !section || (db.sectionItems[section] ?? []).includes(o.uid);
const chosenSkills = (sp: URLSearchParams) => (sp.get('skills') ?? '').split(',').filter(Boolean);
/** The offer's skills: its tags plus the ones recognised in the title (like fit.offer_skills). */
const offerSkills = (o: Offer) => [...(o.tags ?? '').split(', ').filter(Boolean), ...extractSkills(o.title)];
const skillHits = (o: Offer, chosen: string[]) =>
	chosen.filter(s => offerSkills(o).some(have => have.toLowerCase() === s.toLowerCase()));
/** skills=a,b,c&min_skills=2: at least 2 of them (capped at the number of skills, like skill_filter.needed). */
const hasEnoughSkills = (o: Offer, chosen: string[], minSkills: number) =>
	!chosen.length || skillHits(o, chosen).length >= Math.max(1, Math.min(minSkills, chosen.length));

/** The offer as GET /offers returns it: with the ids of its sections and, with the skills filter, the hits. */
const withSectionsAndHits = (o: Offer, chosen: string[]): Offer => ({
	...o,
	sections: db.sections.filter(s => (db.sectionItems[s.id] ?? []).includes(o.uid)).map(s => s.id),
	skill_hits: chosen.length ? skillHits(o, chosen) : null,
});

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

/** Like the backend: max_km=0 means any distance; offers without a route never pass a distance filter. */
const isWithinKm = (o: Offer, maxKm: number) => !maxKm || (o.travel_km != null && o.travel_km <= maxKm);
const byDistance = (a: Offer, b: Offer) => (a.travel_km ?? Infinity) - (b.travel_km ?? Infinity);
const sorted = (rows: Offer[], sort: string | null) => (sort === 'distance' ? rows.toSorted(byDistance) : rows);

const isClosed = (o: Offer) => ['rejected', 'hidden'].includes(o.status);
/** hide_applied=1 leaves out offers already applied to (like APPLIED_SQL in the backend). */
const isAppliedTo = (o: Offer) => ['applied', 'interview'].includes(o.status);
/** Like REVIEWED_NOTES in the backend: the English preset or the older Polish one. */
const isReviewed = (o: Offer) => /reviewed|przejrzan/i.test(o.note ?? '');
/** reviewed=1: the note says "Reviewed" (or "Przejrzane"), reviewed=0: it does not, otherwise any. */
function matchesReviewed(o: Offer, reviewed: string | null): boolean {
	if (reviewed === '1') return isReviewed(o);
	if (reviewed === '0') return !isReviewed(o);
	return true;
}
const isRemoteFromPoland = (o: Offer) => !!o.remote && !o.abroad;
/** Position group from the config: the title contains any of the patterns (like pnorm in the backend, without Polish diacritics). */
function matchesGroup(o: Offer, group: string | null): boolean {
	if (!group) return true;
	const patterns = db.config.title_groups.find(g => g.name.toLowerCase() === group.toLowerCase())?.patterns ?? [];
	return patterns.some(p => o.title.toLowerCase().includes(p.toLowerCase()));
}

/** Working time: any of the asked types; "none" = the offer states none. */
function matchesEmployment(o: Offer, employment: string | null): boolean {
	const asked = (employment ?? '').split(',').filter(Boolean);
	if (!asked.length) return true;
	return asked.some(e => (e === 'none' ? o.employment.length === 0 : o.employment.includes(e)));
}

/** Required English: any of the asked levels; "none" = not stated or the page not read yet. */
function matchesEnglish(o: Offer, english: string | null): boolean {
	const asked = (english ?? '').split(',').filter(Boolean);
	if (!asked.length) return true;
	return asked.some(e => (e === 'none' ? !o.english : o.english === e));
}

/** Last rules "batch" in the mock: what was changed, so it can be undone. */
const rulesLog: { uid: string; status: Offer['status'] }[] = [];

const configWithFiles = (): Config => ({
	...db.config,
	cv_profiles: db.config.cv_profiles.map(p => ({ ...p, file: db.cvFiles[p.id] ?? null })),
});

/**
 * The multipart/form-data file is read from the raw text: request.formData() in Node (undici)
 * does not recognise jsdom File objects – a problem of the test environment only.
 */
async function multipartFile(request: Request): Promise<{ name: string; size: number; text: string } | null> {
	const raw = await request.text();
	// part headers end with an empty line; the content lasts until the next "--granica" separator
	const m = raw.match(/name="file"; filename="([^"]*)"\r?\n(?:[^\r\n]+\r?\n)*\r?\n([\s\S]*?)\r?\n--/);
	return m ? { name: m[1], size: new TextEncoder().encode(m[2]).length, text: m[2] } : null;
}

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

function startJob(job: JobStatus) {
	if (db.job.running) return HttpResponse.json({ ...db.job, started: false });
	db.job = job;
	return HttpResponse.json({ ...db.job, started: true });
}

const isRegistered = (email: string) => email in db.accounts;
const isRightPassword = ({ email, password }: Credentials) => db.accounts[email] === password;

function startSession(email: string) {
	db.user = makeUser({ id: Object.keys(db.accounts).indexOf(email) + 1, email });
	return db.user;
}

// ------------------------------------------------------------------ endpoints

export const handlers = [
	http.get(api('/auth/me'), () =>
		db.user ? HttpResponse.json(db.user) : HttpResponse.json({ error: 'not logged in' }, { status: 401 }),
	),
	http.post(api('/auth/login'), async ({ request }) => {
		const body = (await request.json()) as Credentials;
		if (!isRightPassword(body)) return HttpResponse.json({ error: 'wrong e-mail or password' }, { status: 401 });
		return HttpResponse.json(startSession(body.email));
	}),
	http.post(api('/auth/register'), async ({ request }) => {
		const body = (await request.json()) as Credentials;
		const email = body.email.toLowerCase();
		if (isRegistered(email))
			return HttpResponse.json({ error: 'an account with this e-mail already exists' }, { status: 409 });
		db.accounts = { ...db.accounts, [email]: body.password };
		return HttpResponse.json(startSession(email), { status: 201 });
	}),
	http.post(api('/auth/refresh'), () =>
		db.user ? HttpResponse.json(db.user) : HttpResponse.json({ error: 'log in first' }, { status: 401 }),
	),
	http.post(api('/auth/logout'), () => {
		db.user = null;
		return HttpResponse.json({ ok: true });
	}),

	http.get(api('/meta'), () => HttpResponse.json(makeMeta({ last_seen_at: db.lastSeenAt }))),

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
		Object.assign(o, (await request.json()) as OfferPatch);
		return HttpResponse.json({ ok: true });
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
				body.status ? { status: body.status } : {},
				body.starred != null ? { starred: body.starred } : {},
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
	http.post(api('/rules/preview'), () =>
		HttpResponse.json({
			candidates: db.offers.length,
			total: 1,
			unchecked_uids: [db.offers[0]?.uid].filter(Boolean),
			rules: [
				{
					id: 'b2b',
					name: 'Tylko B2B',
					count: 1,
					samples: [{ uid: 'a', title: 'Junior SQL Developer', company: 'Alfa' }],
				},
			],
		}),
	),
	http.post(api('/rules/apply'), () => {
		const hit = db.offers.filter(o => o.status === 'new' && o.contracts.join() === 'b2b');
		rulesLog.splice(0, rulesLog.length, ...hit.map(o => ({ uid: o.uid, status: o.status })));
		hit.forEach(o => Object.assign(o, { status: 'rejected', rule_applied: 'b2b', rule_name: 'Tylko B2B' }));
		return HttpResponse.json({ batch: hit.length ? 1 : null, total: hit.length, by_rule: { b2b: hit.length } });
	}),
	http.post(api('/rules/block-company'), async ({ request }) => {
		const { company } = (await request.json()) as { company: string };
		const hit = db.offers.filter(o => o.company === company && o.status === 'new');
		hit.forEach(o => Object.assign(o, { status: 'hidden' }));
		return HttpResponse.json({ company, total: hit.length });
	}),
	http.post(api('/rules/undo'), () => {
		rulesLog.forEach(({ uid, status }) =>
			Object.assign(db.offers.find(o => o.uid === uid) ?? {}, { status, rule_applied: null, rule_name: null }),
		);
		const reverted = rulesLog.length;
		rulesLog.splice(0, rulesLog.length);
		return HttpResponse.json({ reverted, skipped: 0 });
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

	http.get(api('/config'), () => HttpResponse.json(configWithFiles())),
	http.put(api('/config'), async ({ request }) => {
		const update = (await request.json()) as ConfigUpdate;
		db.config = {
			...db.config,
			...update,
			sources: { ...db.config.sources, ...(update.sources as Config['sources']) },
		};
		return HttpResponse.json(configWithFiles());
	}),

	http.get(api('/applications/stats'), () => HttpResponse.json(db.applicationStats)),
	http.get(api('/applications/pace'), ({ request }) => {
		const period = (new URL(request.url).searchParams.get('period') ?? 'day') as Pace['period'];
		const goal = db.config.daily_goal ?? 10;
		const today = { ...db.pace.today, goal, target: Math.min(goal, db.pace.today.new) };
		return HttpResponse.json({
			...db.pace,
			period,
			today: { ...today, left: Math.max(0, today.target - today.applied) },
		});
	}),
	http.get(api('/market/salaries'), () => HttpResponse.json(db.salaries)),
	http.get(api('/market/skills'), ({ request }) => {
		db.lastMarketParams = new URL(request.url).searchParams.toString();
		return HttpResponse.json(db.skillGaps);
	}),

	http.post(api('/notify/test'), () =>
		db.config.notify.smtp_host
			? HttpResponse.json({ sent: true, to: db.config.notify.to })
			: HttpResponse.json({ error: 'fill in the SMTP server and the recipient address' }, { status: 400 }),
	),

	http.get(api('/cv/roles'), () => {
		const fromPhrases = db.config.keywords.map(k => k.split('|')[0].trim());
		const fromProfiles = db.config.cv_profiles.flatMap(p => p.roles);
		const roles = [...fromPhrases, ...fromProfiles].filter(
			(r, i, all) => all.findIndex(x => x.toLowerCase() === r.toLowerCase()) === i,
		);
		return HttpResponse.json({ roles, max_roles: 40, max_length: 80 });
	}),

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

	http.post(api('/cv/extract'), async ({ request }) => {
		const { text } = (await request.json()) as { text: string };
		return HttpResponse.json({ skills: extractSkills(text) });
	}),
	http.post(api('/cv/:id/file'), async ({ params, request }) => {
		const file = await multipartFile(request);
		if (!file) return HttpResponse.json({ error: "no file (field 'file')" }, { status: 400 });
		if (!/\.(pdf|docx|txt|md)$/i.test(file.name))
			return HttpResponse.json({ error: 'unsupported file type' }, { status: 400 });
		const info: CvFileInfo = { name: file.name, size: file.size, uploaded: '2026-11-11T12:00:00+00:00' };
		db.cvFiles[String(params.id)] = info;
		return HttpResponse.json({ file: info, skills: extractSkills(file.text), text_chars: file.text.length });
	}),
	http.get(api('/cv/tailor/:uid'), ({ request }) => {
		const profile = new URL(request.url).searchParams.get('profile') || db.tailorPreview.profile;
		return HttpResponse.json({ ...db.tailorPreview, profile, missing_details: missingCvDetails() });
	}),
	http.post(api('/cv/tailor/:uid'), async ({ request }) => {
		const body = (await request.json()) as TailoredCvRequest;
		const missing = missingCvDetails();
		if (missing.length)
			return HttpResponse.json(
				{ error: `fill in your details in My CVs first: ${missing.join(', ')}` },
				{ status: 400 },
			);
		db.lastTailorRequest = body;
		if (body.save_skills) db.config = { ...db.config, cv_profiles: withSkills(body.profile, body.skills) };
		// a string body: jsdom's Blob cannot be read by the fetch Response of every Node version (CI)
		return new HttpResponse('PK fake docx', {
			headers: {
				'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
				'Content-Disposition': 'attachment; filename="CV Jan Kowalski - Alfa.docx"',
			},
		});
	}),
	http.delete(api('/cv/:id/file'), ({ params }) => {
		const existed = String(params.id) in db.cvFiles;
		delete db.cvFiles[String(params.id)];
		return HttpResponse.json({ deleted: existed });
	}),

	// background job: every status read while running advances the progress; after the last step – done
	http.get(api('/scrape/status'), () => {
		if (db.job.running) {
			const done = (db.job.done ?? 0) + 1;
			db.job = done >= (db.job.total ?? 0) ? { ...db.job, done, running: false } : { ...db.job, done };
		}
		return HttpResponse.json(db.job);
	}),
	http.post(api('/scrape'), async ({ request }) => {
		const { only } = (await request.json()) as { only?: string[] };
		const total = only?.length ?? 2;
		return startJob({
			...idleJob,
			running: true,
			phase: 'scrape',
			done: 0,
			total,
			current: 'justjoin.it',
			stats: { justjoin: { found: 10, new: 2 } },
		});
	}),
	http.post(api('/alive'), async ({ request }) => {
		const { uids } = (await request.json()) as { uids?: string[] };
		db.lastAliveUids = uids;
		return startJob({
			...idleJob,
			running: true,
			phase: 'alive',
			done: 0,
			total: uids?.length ?? db.offers.length,
		});
	}),
	http.post(api('/travel'), () =>
		startJob({ ...idleJob, running: true, phase: 'travel', done: 0, total: db.offers.length }),
	),
	http.post(api('/scrape/stop'), () => {
		db.job = { ...db.job, running: false };
		return HttpResponse.json({ stopping: true });
	}),
];

export const server = setupServer(...handlers);

const REQUIRED_CV_DETAILS: CvDetailsField[] = ['full_name', 'email', 'experience'];

/** Required personal details still empty (like cv_details.missing_fields in the backend). */
function missingCvDetails(): CvDetailsField[] {
	return REQUIRED_CV_DETAILS.filter(field => !db.config.cv_details[field]);
}

/** The CV profiles with ticked skills added to one of them (like cv_tailor.with_skills). */
function withSkills(profileId: CvProfile['id'], skills: CvProfile['skills']): CvProfile[] {
	return db.config.cv_profiles.map(p =>
		p.id === profileId ? { ...p, skills: [...p.skills, ...skills.filter(s => !p.skills.includes(s))] } : p,
	);
}
