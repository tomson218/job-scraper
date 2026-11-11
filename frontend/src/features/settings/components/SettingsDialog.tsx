import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CheckField } from "@/components/CheckField";
import { useMeta, type Meta } from "@/features/meta";
import { dateTime } from "@/lib/format";
import { useConfig, useSaveConfig } from "../api";
import { toConfigUpdate, toDraft, type Draft } from "../model/draft";
import type { Config } from "../types";
import { CvEditor } from "./CvEditor";
import { Field, Section, SwitchRow } from "./FormParts";

/** Ustawienia: pobiera świeży config przy każdym otwarciu i edytuje lokalną kopię (draft). */
export function SettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[calc(100vh-2.5rem)] overflow-y-auto sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>Ustawienia</DialogTitle>
          <DialogDescription>Zapisują się do config.json na Twoim komputerze.</DialogDescription>
        </DialogHeader>
        {open && <SettingsBody onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

function SettingsBody({ onClose }: { onClose: () => void }) {
  const cfg = useConfig();
  const meta = useMeta();
  if (cfg.data && meta.data && !cfg.isFetching) return <SettingsForm initial={cfg.data} meta={meta.data} onClose={onClose} />;
  return (
    <p className="flex items-center gap-2 py-10 text-muted-foreground">
      {cfg.isError ? "Nie udało się wczytać ustawień." : <><Loader2 className="size-4 animate-spin" /> ładowanie…</>}
    </p>
  );
}

function SettingsForm({ initial, meta, onClose }: { initial: Config; meta: Meta; onClose: () => void }) {
  const save = useSaveConfig();
  const [d, setD] = useState<Draft>(() => toDraft(initial));
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }));
  const setSource = (key: string, patch: Partial<Config["sources"][string]>) =>
    setD((x) => ({ ...x, sources: { ...x.sources, [key]: { ...x.sources[key], ...patch } } }));
  const sourceNames = Object.fromEntries(meta.sources.map((s) => [s.key, s.name]));

  const submit = () =>
    save.mutate(toConfigUpdate(d), {
      onSuccess: () => { toast.success("Zapisano ustawienia"); onClose(); },
      onError: (e) => toast.error("Nie zapisano: " + e.message),
    });

  return (
    <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <div className="grid gap-5 md:grid-cols-2">
        <Field label="Frazy (jedna w linii)"
          hint={<>Warianty oddzielaj „|” – pierwszy idzie do wyszukiwarek portali, pozostałe służą do dopasowania, np. <code>C#|.NET</code></>}>
          <Textarea rows={12} spellCheck={false} className="field-sizing-fixed font-mono text-xs" value={d.keywords}
            onChange={(e) => set({ keywords: e.target.value })} />
        </Field>
        <div className="grid content-start gap-4">
          <Field label="Pomijaj oferty, których tytuł zawiera (jedna w linii)" hint={<>np. <code>senior</code>, <code>lead</code>, <code>principal</code></>}>
            <Textarea rows={5} spellCheck={false} className="field-sizing-fixed font-mono text-xs" value={d.exclude}
              onChange={(e) => set({ exclude: e.target.value })} />
          </Field>
          <div className="flex flex-wrap gap-4">
            <Field label="Stron na frazę">
              <Input type="number" min={1} max={10} className="w-24" value={d.pages} onChange={(e) => set({ pages: +e.target.value })} />
            </Field>
            <Field label="Lokalizacja (LinkedIn)" className="flex-1">
              <Input value={d.location} onChange={(e) => set({ location: e.target.value })} />
            </Field>
          </div>
          <SwitchRow checked={d.visible} onChange={(visible) => set({ visible })}
            label="Pokazuj okno przeglądarki podczas pobierania (pomaga, gdy portal blokuje)" />
        </div>
      </div>

      <Section title="Moje CV" hint="2–4 profile; przy każdej ofercie liczony jest wynik dopasowania">
        <CvEditor profiles={d.cv} onChange={(cv) => set({ cv })} />
      </Section>

      <Section title="Moje regiony" hint="skrót „moje regiony” w filtrze województw">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-x-3 gap-y-2">
          {meta.voivodeships.map(([k, label]) => (
            <CheckField key={k} label={label} checked={d.myVoi.includes(k)}
              onChange={(on) => set({ myVoi: on ? [...d.myVoi, k] : d.myVoi.filter((x) => x !== k) })} />
          ))}
        </div>
      </Section>

      <Section title="Aktualność ofert">
        <div className="flex flex-wrap items-end gap-6">
          <SwitchRow checked={d.aliveAfter} onChange={(aliveAfter) => set({ aliveAfter })} label="Sprawdzaj automatycznie po każdym pobraniu" />
          <Field label="Sprawdzaj ponownie po (godz.)">
            <Input type="number" min={1} max={720} className="w-24" value={d.aliveHours} onChange={(e) => set({ aliveHours: +e.target.value })} />
          </Field>
        </div>
      </Section>

      <Section title="Portale">
        <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-x-4 gap-y-2.5">
          {Object.entries(d.sources).map(([key, s]) => (
            <SwitchRow key={key} checked={s.enabled} onChange={(enabled) => setSource(key, { enabled })} label={s.name || key} />
          ))}
        </div>
        {Object.entries(d.sources).filter(([, s]) => s.list_urls).map(([key, s]) => (
          <Field key={key} label={`${s.name}: adresy list ofert i wzorzec linku oferty`} hint="jeden adres w linii, {kw} = fraza">
            <Textarea rows={2} spellCheck={false} className="field-sizing-fixed font-mono text-xs" value={(s.list_urls ?? []).join("\n")}
              onChange={(e) => setSource(key, { list_urls: e.target.value.split("\n") })} />
            <Input className="font-mono text-xs" value={s.link_pattern ?? ""} onChange={(e) => setSource(key, { link_pattern: e.target.value })} />
          </Field>
        ))}
      </Section>

      <Section title="Ostatnie pobrania">
        <div className="grid max-h-48 gap-1 overflow-auto text-sm">
          {!meta.runs.length && <span className="text-muted-foreground">Jeszcze nic nie pobierano.</span>}
          {meta.runs.map((r) => (
            <div key={r.finished}>
              <b>{dateTime(r.finished)} — </b>
              {Object.entries(r.stats).map(([k, x], i) => (
                <span key={k}>
                  {i > 0 && " · "}
                  <span className={x.error ? "text-destructive" : ""} title={x.error ?? ""}>
                    {sourceNames[k] ?? k}: {x.error ? "błąd" : `${x.found} (+${x.new})`}
                  </span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </Section>

      <DialogFooter className="sticky -bottom-4 bg-popover">
        <Button type="button" variant="outline" onClick={onClose}>Anuluj</Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending && <Loader2 className="animate-spin" />} Zapisz
        </Button>
      </DialogFooter>
    </form>
  );
}
