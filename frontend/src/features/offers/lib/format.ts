// Etykiety i formatowanie specyficzne dla ofert.
import type { Offer, OfferStatus } from "@/features/offers/types";

export const STATUS_PL: Record<OfferStatus, string> = {
  interesting: "Ciekawa", applied: "Aplikowałem", rejected: "Odrzucona", hidden: "Ukryta", new: "Nowa",
};
export const LEVEL_TXT = { 1: "Junior / staż", 2: "Mid", 3: "wszystkie" } as const;
export const LEVEL_BADGE = { junior: "Junior", mid: "Mid", senior: "Senior" } as const;

const fmt = (n: number) => Math.round(n).toLocaleString("pl-PL");

export function salaryLabel(o: Offer): { main: string; orig: string } {
  if (o.salary_month_min) {
    const lo = o.salary_month_min, hi = o.salary_month_max;
    const rng = hi && hi !== lo ? `${fmt(lo)}–${fmt(hi)}` : fmt(lo);
    const cur = o.salary_currency || "PLN";
    const conv = o.salary_period && o.salary_period !== "month" ? " ≈" : "";
    return { main: `${conv}${rng} ${cur}/mies.`, orig: conv ? o.salary_text ?? "" : "" };
  }
  return { main: o.salary_text || "", orig: "" };
}

const CONTRACT_TAG = /^(uop|b2b|permanent|mandate_contract|specific-task_contract|internship|umowa .*|kontrakt b2b|zlecenie|o dzieło|staż)$/i;
export const isContractTag = (t: string) => CONTRACT_TAG.test(t.trim());
