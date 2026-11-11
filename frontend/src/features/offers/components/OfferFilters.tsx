import { useEffect, useState, type ReactNode } from "react";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Toggle } from "@/components/ui/toggle";
import { CheckField } from "@/components/CheckField";
import { useMeta } from "@/features/meta";
import type { Filters as F, MaxLevel, Sort } from "../filters/model";
import { LEVEL_TXT } from "../lib/format";
import { toggle } from "../lib/toggle";
import { VoivodeshipPicker } from "./VoivodeshipPicker";

interface Props {
  filters: F;
  update: (p: Partial<F>) => void;
  clear: () => void;
}

const NO_CV = "none"; // Radix Select nie pozwala na pustą wartość

/** Wyszukiwarka i wszystkie filtry listy ofert. */
export function OfferFilters({ filters: f, update, clear }: Props) {
  const { data: meta } = useMeta();
  const st = meta?.stats;

  // wyszukiwarka z opóźnieniem 250 ms
  const [q, setQ] = useState(f.q);
  useEffect(() => setQ(f.q), [f.q]);
  useEffect(() => {
    if (q.trim() === f.q) return;
    const t = setTimeout(() => update({ q: q.trim() }), 250);
    return () => clearTimeout(t);
  }, [q, f.q, update]);

  // profil CV, który zniknął z ustawień
  useEffect(() => {
    if (meta && f.cv && f.cv !== "best" && !meta.cv_profiles.some((p) => p.id === f.cv)) update({ cv: "" });
  }, [meta, f.cv, update]);

  return (
    <section className="mx-auto grid max-w-6xl gap-2.5 px-4 pt-4 pb-1 sm:px-7">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input id="q" type="search" className="h-10 bg-card pl-9" autoComplete="off"
          placeholder="Szukaj: stanowisko, firma, miasto, technologia…" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <Row aria-label="Portale">
        {meta?.sources.map((s) => {
          const n = st?.by_source?.[s.key] ?? 0;
          if (!s.enabled && !n) return null;
          return (
            <Chip key={s.key} on={f.sources.includes(s.key)} onClick={() => update({ sources: toggle(f.sources, s.key) })}>
              {s.name}{n ? <span className="font-normal text-muted-foreground">{n}</span> : null}
            </Chip>
          );
        })}
      </Row>

      <Row aria-label="Frazy">
        {meta?.keywords.map((k) => (
          <Chip key={k} on={f.keyword === k} onClick={() => update({ keyword: f.keyword === k ? null : k })}>{k}</Chip>
        ))}
      </Row>

      <Row>
        <span className="text-sm font-semibold">Umowa</span>
        {[...(meta?.contracts ?? []), ["none", "brak info"] as [string, string]].map(([k, label]) => (
          <Chip key={k} on={f.contracts.includes(k)} onClick={() => update({ contracts: toggle(f.contracts, k) })}>{label}</Chip>
        ))}
        <CheckField label="Ukryj tylko-B2B" title="Ukrywa oferty, w których jedyną formą współpracy jest B2B"
          checked={f.nob2b} onChange={(nob2b) => update({ nob2b })} />
      </Row>

      <Row>
        <VoivodeshipPicker filters={f} update={update} />
        <CheckField label="+ zdalne z całej Polski" title="Przy wybranym województwie pokazuj też wszystkie oferty zdalne"
          checked={f.voiRemote} onChange={(voiRemote) => update({ voiRemote })} />
        <Sep />
        <div className="flex items-center gap-3" title="Maksymalny poziom stanowiska">
          <span className="text-sm font-semibold">Poziom do</span>
          <Slider className="w-28" min={1} max={3} step={1} value={[f.maxLevel]}
            onValueChange={([v]) => update({ maxLevel: v as MaxLevel })} aria-label="Maksymalny poziom" />
          <span className="min-w-24 text-sm">{LEVEL_TXT[f.maxLevel]}</span>
        </div>
        <CheckField label="bez podanego poziomu" checked={f.levelUnknown} onChange={(levelUnknown) => update({ levelUnknown })} />
      </Row>

      <Row>
        <CheckField label="Zdalnie" checked={f.remote} onChange={(remote) => update({ remote })} />
        <CheckField label="Z widełkami" checked={f.salary} onChange={(salary) => update({ salary })} />
        <CheckField label="Ukryj nieaktualne" title="Ukrywa oferty, które przy sprawdzaniu zwróciły 404 / przekierowanie / „oferta wygasła”"
          checked={f.hideDead} onChange={(hideDead) => update({ hideDead })} />
        <Sep />
        <Select value={f.cv || NO_CV} onValueChange={(v) => update({ cv: v === NO_CV ? "" : v })}>
          <SelectTrigger size="sm" aria-label="Dopasowanie do CV" className="bg-card"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_CV}>CV: bez dopasowania</SelectItem>
            <SelectItem value="best">CV: najlepszy z moich profili</SelectItem>
            {meta?.cv_profiles.map((p) => <SelectItem key={p.id} value={p.id}>CV: {p.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={String(f.minFit)} onValueChange={(v) => update({ minFit: +v })} disabled={!f.cv}>
          <SelectTrigger size="sm" aria-label="Minimalne dopasowanie" className="bg-card"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="0">dowolne dopasowanie</SelectItem>
            {[40, 55, 70].map((n) => <SelectItem key={n} value={String(n)}>dopasowanie ≥ {n}%</SelectItem>)}
          </SelectContent>
        </Select>
        <Sep />
        <Select value={String(f.days)} onValueChange={(v) => update({ days: +v })}>
          <SelectTrigger size="sm" aria-label="Okres" className="bg-card"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="0">Dowolnie dawno</SelectItem>
            <SelectItem value="1">Znalezione: 24 h</SelectItem>
            <SelectItem value="3">Znalezione: 3 dni</SelectItem>
            <SelectItem value="7">Znalezione: 7 dni</SelectItem>
            <SelectItem value="30">Znalezione: 30 dni</SelectItem>
          </SelectContent>
        </Select>
        <Select value={f.sort} onValueChange={(v) => update({ sort: v as Sort })}>
          <SelectTrigger size="sm" aria-label="Sortowanie" className="bg-card"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="newest">Najnowsze</SelectItem>
            <SelectItem value="seen">Ostatnio znalezione</SelectItem>
            <SelectItem value="fit">Najlepsze dopasowanie do CV</SelectItem>
            <SelectItem value="salary">Najwyższe widełki</SelectItem>
            <SelectItem value="company">Firma A–Z</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="ghost" size="sm" onClick={clear}><X /> wyczyść filtry</Button>
      </Row>
    </section>
  );
}

function Row({ children, ...rest }: { children: ReactNode; "aria-label"?: string }) {
  return <div className="flex flex-wrap items-center gap-2" {...rest}>{children}</div>;
}

const Sep = () => <Separator orientation="vertical" className="mx-1 h-6!" />;

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <Toggle size="sm" variant="outline" pressed={on} onPressedChange={onClick}
      className="h-7 rounded-full bg-card px-3 data-[state=on]:border-primary data-[state=on]:bg-accent data-[state=on]:font-semibold">
      {children}
    </Toggle>
  );
}
