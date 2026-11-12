// Atrapa backendu (MSW) – zachowuje się jak prawdziwe API (filtruje, stronicuje, zapamiętuje zmiany),
// więc testy sprawdzają WYNIK (dane z TanStack Query, cache, to, co widać na ekranie), a nie surowe zapytania HTTP.
// Pojedynczy test może nadpisać zachowanie (np. błąd serwera) przez server.use(...).
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import type { CvFileInfo, CvProfile } from "@/features/cv/types";
import type { JobStatus } from "@/features/jobs/types";
import type { BulkUpdate, Offer, OfferPatch } from "@/features/offers/types";
import type { Config, ConfigUpdate } from "@/features/settings/types";
import { idleJob, makeConfig, makeMeta, makeOffer } from "@/test/fixtures";

/** Ścieżka API zgodna z VITE_API_BASE_URL z .env (jsdom: http://localhost:3000). */
export const api = (path: string) => `${import.meta.env.VITE_API_BASE_URL}${path}`;

/** Stan atrapy backendu – testy mogą go przygotować przed renderem (np. 320 ofert). */
export const db = {
  offers: [] as Offer[],
  config: makeConfig(),
  cvFiles: {} as Record<CvProfile["id"], CvFileInfo>,
  lastSeenAt: "",
  job: idleJob as JobStatus,
};

export function resetDb() {
  db.offers = [
    makeOffer({ uid: "a", title: "Junior SQL Developer", company: "Alfa", status: "new" }),
    makeOffer({ uid: "b", title: "Python Developer", company: "Beta", status: "new", starred: 1, source: "pracuj", remote: 1 }),
    makeOffer({ uid: "c", title: "Data Analyst", company: "Gamma", status: "interesting",
      salary_month_min: 10000, salary_month_max: 14000, salary_currency: "PLN", salary_period: "month",
      cv_ranking: [
        { profile: "cv1", profile_name: "Data", score: 82, has_file: true },
        { profile: "cv2", profile_name: "Web", score: 31, has_file: false },
      ] }),
  ];
  db.config = makeConfig();
  db.cvFiles = {};
  db.lastSeenAt = "";
  db.job = { ...idleJob };
}

// ------------------------------------------------------------------ logika jak w backendzie (uproszczona)

const SKILLS = ["Python", "SQL", "Power BI", "Docker", "React", "TypeScript"];
/** Rozpoznawanie umiejętności w tekście (jak scraper/skills.py, tylko mały słownik). */
export const extractSkills = (text: string) => SKILLS.filter((s) => text.toLowerCase().includes(s.toLowerCase()));

function matching(sp: URLSearchParams): Offer[] {
  const status = sp.get("status") ?? "active";
  const q = (sp.get("q") ?? "").toLowerCase();
  const sources = (sp.get("sources") ?? "").split(",").filter(Boolean);
  return db.offers.filter((o) =>
    (status === "all" ? true
      : status === "active" ? !["rejected", "hidden"].includes(o.status)
      : status === "fresh" ? o.status === "new" && (!db.lastSeenAt || o.first_seen > db.lastSeenAt)
      : status === "starred" ? !!o.starred
      : o.status === status)
    && (!q || `${o.title} ${o.company}`.toLowerCase().includes(q))
    && (!sources.length || sources.includes(o.source))
    && (sp.get("remote") !== "1" || !!o.remote)
    && (sp.get("salary") !== "1" || !!o.salary_month_min));
}

const configWithFiles = (): Config => ({
  ...db.config,
  cv_profiles: db.config.cv_profiles.map((p) => ({ ...p, file: db.cvFiles[p.id] ?? null })),
});

/**
 * Plik z multipart/form-data czytamy z surowego tekstu: request.formData() w Node (undici)
 * nie rozpoznaje obiektów File z jsdom – to problem tylko środowiska testów.
 */
async function multipartFile(request: Request): Promise<{ name: string; size: number; text: string } | null> {
  const raw = await request.text();
  // nagłówki części kończą się pustą linią; treść trwa do następnego separatora "--granica"
  const m = raw.match(/name="file"; filename="([^"]*)"\r?\n(?:[^\r\n]+\r?\n)*\r?\n([\s\S]*?)\r?\n--/);
  return m ? { name: m[1], size: new TextEncoder().encode(m[2]).length, text: m[2] } : null;
}

function startJob(job: JobStatus) {
  if (db.job.running) return HttpResponse.json({ ...db.job, started: false });
  db.job = job;
  return HttpResponse.json({ ...db.job, started: true });
}

// ------------------------------------------------------------------ endpointy

export const handlers = [
  http.get(api("/meta"), () => HttpResponse.json(makeMeta({ last_seen_at: db.lastSeenAt }))),

  http.get(api("/offers"), ({ request }) => {
    const sp = new URL(request.url).searchParams;
    const rows = matching(sp);
    const offset = Number(sp.get("offset") ?? 0), limit = Number(sp.get("limit") ?? 200);
    return HttpResponse.json({ offers: rows.slice(offset, offset + limit), total: rows.length });
  }),
  http.get(api("/offers/uids"), ({ request }) => {
    const rows = matching(new URL(request.url).searchParams);
    return HttpResponse.json({ uids: rows.map((o) => o.uid), total: rows.length });
  }),
  http.patch(api("/offers/:uid"), async ({ params, request }) => {
    const o = db.offers.find((x) => x.uid === params.uid);
    if (!o) return HttpResponse.json({ ok: false });
    Object.assign(o, (await request.json()) as OfferPatch);
    return HttpResponse.json({ ok: true });
  }),
  http.post(api("/offers/bulk"), async ({ request }) => {
    const body = (await request.json()) as BulkUpdate;
    if (body.status === undefined && body.starred === undefined) return HttpResponse.json({ error: "podaj status albo starred" }, { status: 400 });
    const hit = db.offers.filter((o) => body.uids.includes(o.uid));
    hit.forEach((o) => Object.assign(o, body.status ? { status: body.status } : {}, body.starred != null ? { starred: body.starred } : {}));
    return HttpResponse.json({ updated: hit.length });
  }),
  http.post(api("/seen"), () => {
    db.lastSeenAt = new Date().toISOString();
    return HttpResponse.json({ last_seen_at: db.lastSeenAt });
  }),

  http.get(api("/config"), () => HttpResponse.json(configWithFiles())),
  http.put(api("/config"), async ({ request }) => {
    const update = (await request.json()) as ConfigUpdate;
    db.config = { ...db.config, ...update, sources: { ...db.config.sources, ...(update.sources as Config["sources"]) } };
    return HttpResponse.json(configWithFiles());
  }),

  http.post(api("/cv/extract"), async ({ request }) => {
    const { text } = (await request.json()) as { text: string };
    return HttpResponse.json({ skills: extractSkills(text) });
  }),
  http.post(api("/cv/:id/file"), async ({ params, request }) => {
    const file = await multipartFile(request);
    if (!file) return HttpResponse.json({ error: "brak pliku (pole 'file')" }, { status: 400 });
    if (!/\.(pdf|docx|txt|md)$/i.test(file.name)) return HttpResponse.json({ error: "nieobsługiwany typ pliku" }, { status: 400 });
    const info: CvFileInfo = { name: file.name, size: file.size, uploaded: "2026-11-11T12:00:00+00:00" };
    db.cvFiles[String(params.id)] = info;
    return HttpResponse.json({ file: info, skills: extractSkills(file.text), text_chars: file.text.length });
  }),
  http.delete(api("/cv/:id/file"), ({ params }) => {
    const existed = String(params.id) in db.cvFiles;
    delete db.cvFiles[String(params.id)];
    return HttpResponse.json({ deleted: existed });
  }),

  // zadanie w tle: każdy odczyt statusu w trakcie pracy przesuwa postęp; po ostatnim kroku – koniec
  http.get(api("/scrape/status"), () => {
    if (db.job.running) {
      const done = (db.job.done ?? 0) + 1;
      db.job = done >= (db.job.total ?? 0) ? { ...db.job, done, running: false } : { ...db.job, done };
    }
    return HttpResponse.json(db.job);
  }),
  http.post(api("/scrape"), async ({ request }) => {
    const { only } = (await request.json()) as { only?: string[] };
    const total = only?.length ?? 2;
    return startJob({ ...idleJob, running: true, phase: "scrape", done: 0, total, current: "justjoin.it",
      stats: { justjoin: { found: 10, new: 2 } } });
  }),
  http.post(api("/alive"), async ({ request }) => {
    const { uids } = (await request.json()) as { uids?: string[] };
    return startJob({ ...idleJob, running: true, phase: "alive", done: 0, total: uids?.length ?? db.offers.length });
  }),
  http.post(api("/scrape/stop"), () => {
    db.job = { ...db.job, running: false };
    return HttpResponse.json({ stopping: true });
  }),
];

export const server = setupServer(...handlers);
