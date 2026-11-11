import { memo, type ReactNode } from "react";
import { Check, EyeOff, NotebookPen, Star, ThumbsUp, TriangleAlert, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ago, dateTime, splitList } from "@/lib/format";
import { cn } from "@/lib/utils";
import { LEVEL_BADGE, STATUS_PL, isContractTag, salaryLabel } from "../lib/format";
import type { Offer, OfferStatus } from "../types";
import { FitBadge } from "./FitBadge";

export type OfferAction = OfferStatus | "star" | "note";

interface Props {
  offer: Offer;
  isNew: boolean;
  selected: boolean;
  showProfileName: boolean;
  sourceNames: Record<string, string>;
  voiNames: Record<string, string>;
  contractNames: Record<string, string>;
  onPick: (uid: string, checked: boolean, shift: boolean) => void;
  onAction: (offer: Offer, act: OfferAction) => void;
}

const chip = "h-5 rounded-md px-1.5 text-[11.5px] font-normal";

export const OfferItem = memo(function OfferItem(p: Props) {
  const { offer: o, isNew, selected, sourceNames: names } = p;
  const dead = o.alive === "dead";
  const sal = salaryLabel(o);
  const voi = o.voivodeships.map((v) => p.voiNames[v] ?? v);
  const kws = splitList(o.keywords);
  const kwLower = kws.map((k) => k.toLowerCase());
  const tags = splitList(o.tags).filter((t) => !isContractTag(t) && !kwLower.includes(t.toLowerCase())).slice(0, 6);
  const act = (a: OfferAction) => () => p.onAction(o, a);
  const whenTitle = `Znaleziono: ${dateTime(o.first_seen)}` +
    (o.alive_checked ? `\nSprawdzono aktualność: ${dateTime(o.alive_checked)}` +
      (o.alive === "unknown" ? ` (${o.alive_note || "nie udało się"})` : "") : "");

  return (
    <li data-uid={o.uid}
      className={cn(
        "relative grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-1.5 rounded-xl border bg-card py-3.5 pr-4 pl-3 shadow-xs md:grid-cols-[auto_1fr_auto]",
        isNew && "before:absolute before:top-3 before:bottom-3 before:-left-px before:w-[3px] before:rounded-r before:bg-primary",
        selected && "border-primary bg-accent/40",
        (["rejected", "hidden"].includes(o.status) || dead) && "opacity-60",
      )}>
      <Checkbox className="mt-1" checked={selected} aria-label="Zaznacz ofertę"
        onClick={(e) => { e.preventDefault(); p.onPick(o.uid, !selected, e.shiftKey); }} />

      <div className="min-w-0">
        <a className="text-[15.5px] font-semibold tracking-tight hover:underline hover:underline-offset-3 visited:text-muted-foreground"
          href={o.url} target="_blank" rel="noopener noreferrer">{o.title}</a>
        <div className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
          {o.company && <span className="text-foreground">{o.company}</span>}
          {o.company && o.location && "·"}
          {o.location && <span className="max-w-[520px] truncate" title={o.location}>{o.location}</span>}
          {voi.length > 0 && <span className="text-[12.5px]" title="Województwo">({voi.join(", ")})</span>}
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-1">
          {dead && (
            <Badge variant="outline" className={cn(chip, "border-destructive font-semibold text-destructive")} title={o.alive_note ?? ""}>
              <TriangleAlert /> prawdopodobnie nieaktualna
            </Badge>
          )}
          {isNew && <Badge className={cn(chip, "font-bold tracking-wide")}>NOWA</Badge>}
          {o.status !== "new" && <Badge variant="secondary" className={cn(chip, "font-semibold")}>{STATUS_PL[o.status]}</Badge>}
          <Badge variant="secondary" className={cn(chip, "font-semibold")}>{names[o.source] ?? o.source}</Badge>
          {o.also_on?.map((d) => (
            <Badge key={d.url} variant="secondary" className={chip} asChild>
              <a href={d.url} target="_blank" rel="noopener noreferrer" title="Ta sama oferta na innym portalu">
                + {names[d.source] ?? d.source}
              </a>
            </Badge>
          ))}
          {!!o.variants && (
            <Badge variant="secondary" className={chip}
              title="Tyle kopii tego ogłoszenia (np. osobne wpisy dla każdego miasta) zwinięto w tę jedną ofertę">
              +{o.variants} wariantów
            </Badge>
          )}
          {o.contracts.map((c) => (
            <Badge key={c} variant="outline" className={cn(chip, c === "uop" && "border-primary font-semibold text-primary")}>
              {p.contractNames[c] ?? c}
            </Badge>
          ))}
          {o.level && (
            <Badge variant="secondary" className={cn(chip,
              o.level === "junior" && "bg-accent font-semibold text-primary", o.level === "senior" && "text-warn")}>
              {LEVEL_BADGE[o.level]}
            </Badge>
          )}
          {!!o.remote && <Badge variant="secondary" className={chip}>Zdalnie</Badge>}
          {kws.map((k) => <Badge key={"k" + k} variant="outline" className={chip}>{k}</Badge>)}
          {tags.map((t) => <Badge key={"t" + t} variant="secondary" className={cn(chip, "text-muted-foreground")}>{t}</Badge>)}
        </div>
      </div>

      <div className="col-start-2 flex flex-col items-start gap-1.5 md:col-start-auto md:min-w-48 md:items-end">
        {o.fit && <FitBadge fit={o.fit} showProfileName={p.showProfileName} />}
        {sal.main
          ? <div className="font-semibold whitespace-nowrap tabular-nums" title={sal.orig}>{sal.main}</div>
          : <div className="text-sm text-muted-foreground">brak widełek</div>}
        <div className="text-xs text-muted-foreground" title={whenTitle}>
          {(o.published_at ? "opublikowano " + ago(o.published_at) : "znaleziono " + ago(o.first_seen)) +
            (o.alive === "ok" ? " · ✓ aktualna" : "")}
        </div>
        <div className="flex gap-1">
          <ActionBtn on={!!o.starred} label="Ulubiona" onClick={act("star")}
            className={o.starred ? "border-star text-star bg-transparent!" : ""}>
            <Star className={o.starred ? "fill-current" : ""} />
          </ActionBtn>
          <ActionBtn on={o.status === "interesting"} label="Ciekawa" onClick={act("interesting")}><ThumbsUp /></ActionBtn>
          <ActionBtn on={o.status === "applied"} label="Aplikowałem" onClick={act("applied")} wide><Check /> Aplikowałem</ActionBtn>
          <ActionBtn on={o.status === "rejected"} label="Odrzuć (nie dla mnie)" onClick={act("rejected")}><X /></ActionBtn>
          <ActionBtn on={o.status === "hidden"} label="Ukryj" onClick={act("hidden")}><EyeOff /></ActionBtn>
          <ActionBtn on={false} label="Notatka" onClick={act("note")}><NotebookPen /></ActionBtn>
        </div>
      </div>

      {o.note && (
        <div className="col-start-2 -col-end-1 rounded-md bg-muted px-2.5 py-1.5 text-sm whitespace-pre-wrap">{o.note}</div>
      )}
    </li>
  );
});

function ActionBtn({ on, label, onClick, wide, className, children }: {
  on: boolean; label: string; onClick: () => void; wide?: boolean; className?: string; children: ReactNode;
}) {
  return (
    <Button variant="outline" size={wide ? "sm" : "icon-sm"} title={label} aria-label={label} aria-pressed={on}
      onClick={onClick} className={cn(on && "border-primary bg-accent", className)}>
      {children}
    </Button>
  );
}
