import { memo, type ReactNode } from "react";
import { Check, EyeOff, FileCheck2, NotebookPen, Star, ThumbsUp, TriangleAlert, X } from "lucide-react";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { ago, dateTime, splitList } from "@/shared/lib/format";
import { cn } from "@/shared/lib/utils";
import { LEVEL_BADGE, STATUS_PL, isContractTag, salaryLabel } from "@/features/offers/lib/format";
import type { CvMatch, Offer, OfferAction } from "@/features/offers/types";
import { ApplyWithCv } from "@/features/offers/components/ApplyWithCv";
import { FitBadge } from "@/features/offers/components/FitBadge";

interface Props {
  offer: Offer;
  isNew: boolean;
  selected: boolean;
  showProfileName: boolean;
  sourceNames: Record<string, string>;
  voiNames: Record<string, string>;
  contractNames: Record<string, string>;
  cvNames: Record<string, string>;
  onPick: (uid: string, checked: boolean, shift: boolean) => void;
  onAction: (offer: Offer, act: OfferAction) => void;
  onApply: (offer: Offer, cv: CvMatch) => void;
}

const chip = "h-5 rounded-md px-1.5 text-[11.5px] font-normal";

/** Jedna oferta: <article> w elemencie listy (<li> w OfferList). */
export const OfferItem = memo(function OfferItem(p: Props) {
  const { offer: o, isNew, selected, sourceNames: names } = p;
  const dead = o.alive === "dead";
  const sal = salaryLabel(o);
  const voi = o.voivodeships.map((v) => p.voiNames[v] ?? v);
  const kws = splitList(o.keywords);
  const kwLower = kws.map((k) => k.toLowerCase());
  const tags = splitList(o.tags).filter((t) => !isContractTag(t) && !kwLower.includes(t.toLowerCase())).slice(0, 6);
  const act = (a: OfferAction) => () => p.onAction(o, a);
  const shownDate = o.published_at || o.first_seen;
  const whenTitle = `Znaleziono: ${dateTime(o.first_seen)}` +
    (o.alive_checked ? `\nSprawdzono aktualność: ${dateTime(o.alive_checked)}` +
      (o.alive === "unknown" ? ` (${o.alive_note || "nie udało się"})` : "") : "");
  const titleId = `offer-${o.uid}-title`;

  return (
    <li data-uid={o.uid}>
      <article aria-labelledby={titleId}
        className={cn(
          "relative grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-1.5 rounded-xl border bg-card py-3.5 pr-4 pl-3 shadow-xs md:grid-cols-[auto_1fr_auto]",
          isNew && "before:absolute before:top-3 before:bottom-3 before:-left-px before:w-[3px] before:rounded-r before:bg-primary",
          selected && "border-primary bg-accent/40",
          (["rejected", "hidden"].includes(o.status) || dead) && "opacity-60",
        )}>
        <Checkbox className="mt-1" checked={selected} aria-label="Zaznacz ofertę"
          onClick={(e) => { e.preventDefault(); p.onPick(o.uid, !selected, e.shiftKey); }} />

        <header className="min-w-0">
          <h3 id={titleId} className="text-[15.5px] font-semibold tracking-tight">
            <a className="hover:underline hover:underline-offset-3 visited:text-muted-foreground"
              href={o.url} target="_blank" rel="noopener noreferrer">{o.title}</a>
          </h3>
          <p className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
            {o.company && <span className="text-foreground">{o.company}</span>}
            {o.company && o.location && <span aria-hidden="true">·</span>}
            {o.location && <span className="max-w-[520px] truncate" title={o.location}>{o.location}</span>}
            {voi.length > 0 && <span className="text-[12.5px]" title="Województwo">({voi.join(", ")})</span>}
          </p>
          <ul className="mt-1.5 flex flex-wrap items-center gap-1" aria-label="Cechy oferty">
            {dead && (
              <Tag><Badge variant="outline" className={cn(chip, "border-destructive font-semibold text-destructive")} title={o.alive_note ?? ""}>
                <TriangleAlert /> prawdopodobnie nieaktualna
              </Badge></Tag>
            )}
            {isNew && <Tag><Badge className={cn(chip, "font-bold tracking-wide")}>NOWA</Badge></Tag>}
            {o.status !== "new" && <Tag><Badge variant="secondary" className={cn(chip, "font-semibold")}>{STATUS_PL[o.status]}</Badge></Tag>}
            {o.applied_cv && (
              <Tag><Badge variant="outline" className={cn(chip, "border-primary text-primary")} title="CV wysłane z tą aplikacją">
                <FileCheck2 /> wysłane CV: {p.cvNames[o.applied_cv] ?? o.applied_cv}
              </Badge></Tag>
            )}
            <Tag><Badge variant="secondary" className={cn(chip, "font-semibold")}>{names[o.source] ?? o.source}</Badge></Tag>
            {o.also_on?.map((d) => (
              <Tag key={d.url}><Badge variant="secondary" className={chip} asChild>
                <a href={d.url} target="_blank" rel="noopener noreferrer" title="Ta sama oferta na innym portalu">
                  + {names[d.source] ?? d.source}
                </a>
              </Badge></Tag>
            ))}
            {!!o.variants && (
              <Tag><Badge variant="secondary" className={chip}
                title="Tyle kopii tego ogłoszenia (np. osobne wpisy dla każdego miasta) zwinięto w tę jedną ofertę">
                +{o.variants} wariantów
              </Badge></Tag>
            )}
            {o.contracts.map((c) => (
              <Tag key={c}><Badge variant="outline" className={cn(chip, c === "uop" && "border-primary font-semibold text-primary")}>
                {p.contractNames[c] ?? c}
              </Badge></Tag>
            ))}
            {o.level && (
              <Tag><Badge variant="secondary" className={cn(chip,
                o.level === "junior" && "bg-accent font-semibold text-primary", o.level === "senior" && "text-warn")}>
                {LEVEL_BADGE[o.level]}
              </Badge></Tag>
            )}
            {!!o.remote && <Tag><Badge variant="secondary" className={chip}>Zdalnie</Badge></Tag>}
            {kws.map((k) => <Tag key={"k" + k}><Badge variant="outline" className={chip}>{k}</Badge></Tag>)}
            {tags.map((t) => <Tag key={"t" + t}><Badge variant="secondary" className={cn(chip, "text-muted-foreground")}>{t}</Badge></Tag>)}
          </ul>
        </header>

        <aside className="col-start-2 flex flex-col items-start gap-1.5 md:col-start-auto md:min-w-48 md:items-end" aria-label="Szczegóły i akcje">
          {o.fit && <FitBadge fit={o.fit} showProfileName={p.showProfileName} />}
          {sal.main
            ? <data value={o.salary_month_min ?? ""} className="font-semibold whitespace-nowrap tabular-nums" title={sal.orig}>{sal.main}</data>
            : <span className="text-sm text-muted-foreground">brak widełek</span>}
          <span className="text-xs text-muted-foreground" title={whenTitle}>
            {o.published_at ? "opublikowano " : "znaleziono "}
            <time dateTime={shownDate}>{ago(shownDate)}</time>
            {o.alive === "ok" && " · ✓ aktualna"}
          </span>
          <ApplyWithCv offer={o} onApply={p.onApply} />
          <menu className="flex gap-1" aria-label="Akcje oferty">
            <li><ActionBtn on={!!o.starred} label="Ulubiona" onClick={act("star")}
              className={o.starred ? "border-star text-star bg-transparent!" : ""}>
              <Star className={o.starred ? "fill-current" : ""} />
            </ActionBtn></li>
            <li><ActionBtn on={o.status === "interesting"} label="Ciekawa" onClick={act("interesting")}><ThumbsUp /></ActionBtn></li>
            <li><ActionBtn on={o.status === "applied"} label="Aplikowałem" onClick={act("applied")} wide><Check /> Aplikowałem</ActionBtn></li>
            <li><ActionBtn on={o.status === "rejected"} label="Odrzuć (nie dla mnie)" onClick={act("rejected")}><X /></ActionBtn></li>
            <li><ActionBtn on={o.status === "hidden"} label="Ukryj" onClick={act("hidden")}><EyeOff /></ActionBtn></li>
            <li><ActionBtn on={false} label="Notatka" onClick={act("note")}><NotebookPen /></ActionBtn></li>
          </menu>
        </aside>

        {o.note && (
          <p className="col-start-2 -col-end-1 rounded-md bg-muted px-2.5 py-1.5 text-sm whitespace-pre-wrap" aria-label="Notatka">{o.note}</p>
        )}
      </article>
    </li>
  );
});

const Tag = ({ children }: { children: ReactNode }) => <li className="contents">{children}</li>;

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
