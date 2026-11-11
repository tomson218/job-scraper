import { useState } from "react";
import { ChevronRight, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import type { Level } from "@/features/offers";
import { lines } from "@/lib/format";
import { useCvExtract } from "../api";
import type { CvProfile } from "../types";

/** Edycja 2–4 profili CV + wyciąganie umiejętności z wklejonej treści CV. */
export function CvEditor({ profiles, onChange }: { profiles: CvProfile[]; onChange: (p: CvProfile[]) => void }) {
  const extract = useCvExtract();
  const [cvText, setCvText] = useState("");
  const [target, setTarget] = useState(0);
  const upd = (i: number, patch: Partial<CvProfile>) => onChange(profiles.map((p, j) => (j === i ? { ...p, ...patch } : p)));

  const add = () => profiles.length < 4 && onChange([...profiles, {
    id: "cv" + Date.now().toString(36), name: `CV ${profiles.length + 1}`, roles: [], skills: [], years: 0, level: "junior",
  }]);

  const runExtract = () => {
    const p = profiles[target];
    if (!p) return void toast.warning("Najpierw dodaj profil");
    extract.mutate(cvText, {
      onSuccess: (r) => {
        const have = new Set(p.skills.map((s) => s.toLowerCase()));
        const added = r.skills.filter((s) => !have.has(s.toLowerCase()));
        upd(target, { skills: [...p.skills, ...added] });
        toast(added.length ? `Dopisano: ${added.join(", ")}` : "Nie znalazłem nowych umiejętności");
      },
      onError: (e) => toast.error(e.message),
    });
  };

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(280px,1fr))]">
        {profiles.map((p, i) => (
          <fieldset key={p.id} className="grid content-start gap-2.5 rounded-xl border bg-muted/30 p-3">
            <div className="flex items-center gap-2">
              <Input value={p.name} placeholder="Nazwa profilu, np. Data Engineer" aria-label="Nazwa profilu"
                className="font-semibold" onChange={(e) => upd(i, { name: e.target.value })} />
              <Button type="button" variant="ghost" size="icon-sm" className="text-destructive" title="Usuń profil"
                onClick={() => onChange(profiles.filter((_, j) => j !== i))}><Trash2 /></Button>
            </div>
            <ListArea label="Stanowiska (jedno w linii – dopasowanie po tytule)" rows={3}
              value={p.roles} onChange={(roles) => upd(i, { roles })} />
            <ListArea label="Umiejętności / technologie (jedna w linii lub po przecinku)" rows={4}
              value={p.skills} onChange={(skills) => upd(i, { skills })} />
            <div className="flex gap-3">
              <div className="grid gap-1">
                <Label className="text-xs font-normal text-muted-foreground">Lata doświadczenia</Label>
                <Input type="number" min={0} max={40} step={0.5} className="w-24" value={p.years ?? 0}
                  onChange={(e) => upd(i, { years: +e.target.value || 0 })} />
              </div>
              <div className="grid flex-1 gap-1">
                <Label className="text-xs font-normal text-muted-foreground">Twój poziom</Label>
                <Select value={p.level} onValueChange={(v) => upd(i, { level: v as Level })}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(["junior", "mid", "senior"] as const).map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </fieldset>
        ))}
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <Button type="button" variant="outline" disabled={profiles.length >= 4} onClick={add}><Plus /> Dodaj profil</Button>
        <Collapsible className="min-w-64 flex-1">
          <CollapsibleTrigger asChild>
            <Button type="button" variant="link" className="group px-0">
              <ChevronRight className="transition-transform group-data-[state=open]:rotate-90" /> Wyciągnij umiejętności z treści CV
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="grid gap-2 pt-1">
            <Textarea rows={5} className="field-sizing-fixed" value={cvText} onChange={(e) => setCvText(e.target.value)}
              placeholder="Wklej tutaj tekst swojego CV (zostaje u Ciebie na komputerze)…" />
            <div className="flex flex-wrap gap-2">
              <Select value={String(target)} onValueChange={(v) => setTarget(+v)} disabled={!profiles.length}>
                <SelectTrigger><SelectValue placeholder="brak profili" /></SelectTrigger>
                <SelectContent>
                  {profiles.map((p, i) => <SelectItem key={p.id} value={String(i)}>do profilu: {p.name || `CV ${i + 1}`}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button type="button" variant="outline" disabled={extract.isPending || !cvText.trim()} onClick={runExtract}>
                {extract.isPending && <Loader2 className="animate-spin" />} Dopisz znalezione umiejętności
              </Button>
            </div>
          </CollapsibleContent>
        </Collapsible>
      </div>
    </>
  );
}

/** Textarea edytująca listę – trzyma surowy tekst, żeby przecinki/nowe linie nie znikały w trakcie pisania. */
function ListArea({ label, rows, value, onChange }: { label: string; rows: number; value: string[]; onChange: (v: string[]) => void }) {
  const [text, setText] = useState(value.join("\n"));
  const [synced, setSynced] = useState(value);
  if (value !== synced && lines(text, true).join("\n") !== value.join("\n")) {
    // zmiana z zewnątrz (np. „Dopisz znalezione umiejętności”)
    setSynced(value);
    setText(value.join("\n"));
  }
  return (
    <div className="grid gap-1">
      <Label className="text-xs font-normal text-muted-foreground">{label}</Label>
      <Textarea rows={rows} spellCheck={false} className="min-h-0 field-sizing-fixed font-mono text-xs" value={text}
        onChange={(e) => { setText(e.target.value); const v = lines(e.target.value, true); setSynced(v); onChange(v); }} />
    </div>
  );
}
