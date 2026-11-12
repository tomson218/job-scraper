// Atrapa backendu (MSW) – przechwytuje zapytania axiosa na poziomie sieci.
// Domyślne handlery wystarczają do wyrenderowania aplikacji; w testach nadpisuj je przez server.use(...).
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import type { Offer } from "@/features/offers/types";
import { idleJob, makeConfig, makeMeta, makeOffer } from "@/test/fixtures";

/** Ścieżka API zgodna z VITE_API_BASE_URL z .env (jsdom: http://localhost:3000). */
export const api = (path: string) => `${import.meta.env.VITE_API_BASE_URL}${path}`;

/** Zapytania, które dotarły do atrapy – do asercji „co wysłał frontend”. */
export const requests: { method: string; url: URL; body: unknown }[] = [];

export const db = { offers: [] as Offer[] };

export function resetDb() {
  db.offers = [
    makeOffer({ uid: "a", title: "Junior SQL Developer", company: "Alfa", status: "new" }),
    makeOffer({ uid: "b", title: "Python Developer", company: "Beta", status: "new", starred: 1 }),
    makeOffer({ uid: "c", title: "Data Analyst", company: "Gamma", status: "interesting",
      salary_month_min: 10000, salary_month_max: 14000, salary_currency: "PLN", salary_period: "month",
      cv_ranking: [
        { profile: "cv1", profile_name: "Data", score: 82, has_file: true },
        { profile: "cv2", profile_name: "Web", score: 31, has_file: false },
      ] }),
  ];
  requests.length = 0;
}

function byStatus(status: string) {
  return db.offers.filter((o) =>
    status === "all" ? true
    : status === "active" ? !["rejected", "hidden"].includes(o.status)
    : status === "fresh" ? o.status === "new"
    : status === "starred" ? !!o.starred
    : o.status === status);
}

/**
 * Pliki z multipart/form-data czytamy z surowego tekstu: request.formData() w Node (undici)
 * nie rozpoznaje obiektów File z jsdom i rzuca AssertionError – to problem tylko środowiska testów.
 */
export async function multipartFile(request: Request): Promise<{ name: string; size: number } | null> {
  const text = await request.clone().text();
  // nagłówki części kończą się pustą linią; treść trwa do następnego separatora "--granica"
  const m = text.match(/name="file"; filename="([^"]*)"\r?\n(?:[^\r\n]+\r?\n)*\r?\n([\s\S]*?)\r?\n--/);
  return m ? { name: m[1], size: new TextEncoder().encode(m[2]).length } : null;
}

/** Zapis zapytania: wpis od razu (kolejność), treść uzupełniana po odczytaniu body. */
function record(request: Request): Promise<void> {
  const entry: (typeof requests)[number] = { method: request.method, url: new URL(request.url), body: undefined };
  requests.push(entry);
  const read = async () => {
    if (request.headers.get("content-type")?.includes("multipart/form-data")) {
      entry.body = { file: await multipartFile(request) };
    } else if (request.method !== "GET") {
      const text = await request.clone().text();
      entry.body = text ? JSON.parse(text) : undefined;
    }
  };
  const done = read();
  pending.add(done);
  return done.finally(() => pending.delete(done));
}

const pending = new Set<Promise<void>>();
/** Czeka, aż treść wszystkich zapisanych zapytań zostanie odczytana. */
export const recorded = () => Promise.all(pending);

export const handlers = [
  http.get(api("/meta"), () => HttpResponse.json(makeMeta())),
  http.get(api("/scrape/status"), () => HttpResponse.json(idleJob)),
  http.get(api("/config"), () => HttpResponse.json(makeConfig())),
  http.get(api("/offers/uids"), ({ request }) => {
    const rows = byStatus(new URL(request.url).searchParams.get("status") ?? "active");
    return HttpResponse.json({ uids: rows.map((o) => o.uid), total: rows.length });
  }),
  http.get(api("/offers"), ({ request }) => {
    const p = new URL(request.url).searchParams;
    const rows = byStatus(p.get("status") ?? "active");
    const offset = Number(p.get("offset") ?? 0), limit = Number(p.get("limit") ?? 200);
    return HttpResponse.json({ offers: rows.slice(offset, offset + limit), total: rows.length });
  }),
  http.patch(api("/offers/:uid"), async ({ params, request }) => {
    const o = db.offers.find((x) => x.uid === params.uid);
    if (!o) return HttpResponse.json({ error: "nie ma takiej oferty" }, { status: 404 });
    Object.assign(o, await request.json());
    return HttpResponse.json({ ok: true });
  }),
  http.post(api("/offers/bulk"), async ({ request }) => {
    const body = (await request.json()) as { uids: string[]; status?: Offer["status"]; starred?: number };
    const hit = db.offers.filter((o) => body.uids.includes(o.uid));
    hit.forEach((o) => Object.assign(o, body.status ? { status: body.status } : {}, body.starred != null ? { starred: body.starred } : {}));
    return HttpResponse.json({ updated: hit.length });
  }),
  http.post(api("/seen"), () => HttpResponse.json({ last_seen_at: "2026-11-11T12:00:00+00:00" })),
  http.put(api("/config"), async ({ request }) => HttpResponse.json({ ...makeConfig(), ...((await request.json()) as object) })),
  http.post(api("/cv/extract"), () => HttpResponse.json({ skills: ["Python", "SQL", "Power BI"] })),
  http.post(api("/cv/:id/file"), async ({ request }) => {
    const file = await multipartFile(request);
    if (!file) return HttpResponse.json({ error: "brak pliku (pole 'file')" }, { status: 400 });
    if (!file.name.match(/\.(pdf|docx|txt|md)$/i)) return HttpResponse.json({ error: "nieobsługiwany typ pliku" }, { status: 400 });
    return HttpResponse.json({
      file: { name: file.name, size: file.size, uploaded: "2026-11-11T12:00:00+00:00" },
      skills: ["Python", "SQL", "Docker"], text_chars: 120,
    });
  }),
  http.delete(api("/cv/:id/file"), () => HttpResponse.json({ deleted: true })),
  http.post(api("/scrape"), () => HttpResponse.json({ ...idleJob, running: true, started: true })),
  http.post(api("/alive"), () => HttpResponse.json({ ...idleJob, running: true, phase: "alive", started: true })),
];

export const server = setupServer(...handlers);

// Każde zapytanie (także obsłużone przez server.use(...) w pojedynczym teście) trafia do `requests`.
server.events.on("request:start", ({ request }) => { void record(request); });
