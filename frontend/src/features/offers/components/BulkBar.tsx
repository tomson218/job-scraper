import { useState } from "react";
import { FolderInput, ShieldCheck, Star, X } from "lucide-react";
import { Button } from "@/shared/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/components/ui/select";
import { STATUS_PL } from "@/features/offers/lib/format";
import type { BulkAction, OfferSelection, OfferStatus } from "@/features/offers/types";

/** Sekcje, do których można przenieść zaznaczone oferty (kolejność jak w zakładkach). */
const MOVE_TARGETS: { status: OfferStatus; label: (typeof STATUS_PL)[OfferStatus] }[] = [
  { status: "new", label: "Nowe / do przejrzenia" },
  { status: "interesting", label: "Ciekawe" },
  { status: "applied", label: STATUS_PL.applied },
  { status: "rejected", label: "Odrzucone" },
  { status: "hidden", label: "Ukryte" },
];

interface Props {
  count: OfferSelection["size"];
  /** zaznaczono wszystkie pasujące do filtrów (także niezaładowane) */
  allMatching: boolean;
  busy: boolean;
  onAction: (a: BulkAction) => void;
}

/** Pasek akcji na zaznaczonych ofertach (przyklejony na dole ekranu). */
export function BulkBar({ count, allMatching, busy, onAction }: Props) {
  const [target, setTarget] = useState<OfferStatus | "">("");

  return (
    <aside aria-label="Zaznaczone oferty"
      className="fixed bottom-5 left-1/2 z-30 max-w-[calc(100vw-1.5rem)] -translate-x-1/2 rounded-xl border border-primary bg-card px-3 py-2 shadow-xl">
      <menu role="toolbar" aria-label="Akcje na zaznaczonych" className="flex flex-wrap items-center justify-center gap-1.5">
        <li><output className="mr-1.5 text-sm font-semibold" aria-live="polite">
          Zaznaczono: {count}{allMatching && " (wszystkie pasujące)"}
        </output></li>
        <li className="flex items-center gap-1">
          <Select value={target} onValueChange={(v) => setTarget(v as OfferStatus)}>
            <SelectTrigger size="sm" aria-label="Przenieś do sekcji" className="min-w-40">
              <FolderInput className="text-muted-foreground" /><SelectValue placeholder="Przenieś do…" />
            </SelectTrigger>
            <SelectContent>
              {MOVE_TARGETS.map((t) => <SelectItem key={t.status} value={t.status}>{t.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button size="sm" disabled={!target || busy}
            onClick={() => { if (target) { onAction({ type: "move", status: target }); setTarget(""); } }}>
            Przenieś
          </Button>
        </li>
        <li><Button variant="outline" size="sm" disabled={busy} onClick={() => onAction({ type: "star" })}>
          <Star className="fill-current text-star" /> Do ulubionych
        </Button></li>
        <li><Button variant="outline" size="sm" disabled={busy} onClick={() => onAction({ type: "unstar" })}>
          <Star /> Z ulubionych
        </Button></li>
        <li><Button variant="outline" size="sm" disabled={busy} title="Sprawdź teraz, czy zaznaczone oferty są aktualne"
          onClick={() => onAction({ type: "alive" })}>
          <ShieldCheck /> Sprawdź aktualność
        </Button></li>
        <li><Button variant="ghost" size="sm" onClick={() => onAction({ type: "clear" })}><X /> odznacz</Button></li>
      </menu>
    </aside>
  );
}
