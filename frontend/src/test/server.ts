// Atrapa backendu (MSW) – przechwytuje zapytania axiosa na poziomie sieci.
// Domyślne handlery wystarczają do wyrenderowania aplikacji; w testach nadpisuj je przez server.use(...).
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import type { Offer } from "@/features/offers/types";
import { idleJob, makeConfig, makeMeta, makeOffer } from "./fixtures";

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
      salary_month_min: 10000, salary_month_max: 14000, salary_currency: "PLN", salary_period: "month" }),
  ];
  requests.length = 0;
}

async function record(request: Request) {
  const text = request.method === "GET" ? "" : await request.clone().text();
  requests.push({ method: request.method, url: new URL(request.url), body: text ? JSON.parse(text) : undefined });
}

export const handlers = [
  http.all(api("/*"), async ({ request }) => { await record(request); }), // tylko zapis, bez odpowiedzi
  http.get(api("/meta"), () => HttpResponse.json(makeMeta())),
  http.get(api("/scrape/status"), () => HttpResponse.json(idleJob)),
  http.get(api("/config"), () => HttpResponse.json(makeConfig())),
  http.get(api("/offers"), ({ request }) => {
    const p = new URL(request.url).searchParams;
    const status = p.get("status") ?? "active";
    const rows = db.offers.filter((o) =>
      status === "all" ? true
      : status === "active" ? !["rejected", "hidden"].includes(o.status)
      : status === "fresh" ? o.status === "new"
      : status === "starred" ? !!o.starred
      : o.status === status);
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
  http.post(api("/scrape"), () => HttpResponse.json({ ...idleJob, running: true, started: true })),
  http.post(api("/alive"), () => HttpResponse.json({ ...idleJob, running: true, phase: "alive", started: true })),
];

export const server = setupServer(...handlers);
