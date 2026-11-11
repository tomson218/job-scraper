// Ogólne formatowanie (daty, listy) – współdzielone przez feature'y.

export function ago(iso?: string | null): string {
  if (!iso) return "";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (Number.isNaN(s)) return "";
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min temu`;
  if (s < 86400) return `${Math.round(s / 3600)} godz. temu`;
  const d = Math.round(s / 86400);
  return d === 1 ? "wczoraj" : d < 30 ? `${d} dni temu` : new Date(iso).toLocaleDateString("pl-PL");
}

export const dateTime = (iso: string) => new Date(iso).toLocaleString("pl-PL");

export const splitList = (s?: string | null) => (s ? s.split(", ").filter(Boolean) : []);

/** Tekst z textarea -> lista (linie albo przecinki). */
export const lines = (txt: string, commas = false) =>
  txt.split(commas ? /\n|,/ : /\n/).map((x) => x.trim()).filter(Boolean);
