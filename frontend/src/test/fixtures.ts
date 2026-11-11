// Dane testowe – kształty zgodne z odpowiedziami backendu.
import type { JobStatus } from "@/features/jobs/types";
import type { Meta } from "@/features/meta/types";
import type { Offer } from "@/features/offers/types";
import type { Config } from "@/features/settings/types";

let seq = 0;

export function makeOffer(over: Partial<Offer> = {}): Offer {
  seq += 1;
  return {
    uid: `uid-${seq}`,
    source: "justjoin",
    url: `https://example.com/offer/${seq}`,
    title: `Oferta ${seq}`,
    company: `Firma ${seq}`,
    location: "Kraków",
    remote: 0,
    level: null,
    salary_text: "",
    salary_month_min: null,
    salary_month_max: null,
    keywords: "SQL",
    tags: "",
    status: "new",
    starred: 0,
    note: "",
    published_at: null,
    first_seen: "2026-11-10T10:00:00+00:00",
    alive: null,
    also_on: [],
    variants: 0,
    contracts: [],
    voivodeships: ["malopolskie"],
    fit: null,
    cv_ranking: [],
    applied_cv: null,
    ...over,
  };
}

export function makeMeta(over: Partial<Meta> = {}): Meta {
  return {
    sources: [
      { key: "justjoin", name: "justjoin.it", enabled: true },
      { key: "pracuj", name: "pracuj.pl", enabled: true },
    ],
    keywords: ["SQL", "Python Developer"],
    voivodeships: [["malopolskie", "małopolskie"], ["swietokrzyskie", "świętokrzyskie"]],
    my_voivodeships: ["swietokrzyskie"],
    contracts: [["uop", "UoP"], ["b2b", "B2B"]],
    cv_profiles: [
      { id: "cv1", name: "Data", file: { name: "cv-data.pdf", size: 52000, uploaded: "2026-11-01T10:00:00+00:00" } },
      { id: "cv2", name: "Web", file: null },
    ],
    stats: {
      by_status: { new: 3, applied: 1 }, by_source: { justjoin: 3, pracuj: 1 },
      by_voivodeship: { malopolskie: 4 }, starred: 1, total: 4, dead: 0, variants: 0,
    },
    last_seen_at: "",
    runs: [],
    ...over,
  };
}

export function makeConfig(over: Partial<Config> = {}): Config {
  return {
    keywords: ["SQL", "C#|.NET"],
    exclude_keywords: ["senior"],
    location: "Polska",
    max_pages: 2,
    headless: true,
    sources: {
      justjoin: { enabled: true, name: "justjoin.it" },
      solidjobs: { enabled: false, name: "solid.jobs", list_urls: ["https://solid.jobs/{kw}"], link_pattern: "/offer/" },
    },
    cv_profiles: [{ id: "cv1", name: "Data", roles: ["Data Engineer"], skills: ["SQL"], years: 1, level: "junior" }],
    my_voivodeships: ["swietokrzyskie"],
    alive_check: { after_scrape: true, hours: 24 },
    ...over,
  };
}

export const idleJob: JobStatus = { running: false, done: 0, total: 0, stats: {}, log: [], phase: "", current: "" };
