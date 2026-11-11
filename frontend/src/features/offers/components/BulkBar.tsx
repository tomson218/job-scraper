import type { ReactNode } from "react";
import { Check, EyeOff, RotateCcw, ShieldCheck, Star, ThumbsUp, X } from "lucide-react";
import { Button } from "@/components/ui/button";

export type BulkAction = "star" | "unstar" | "interesting" | "applied" | "rejected" | "hidden" | "new" | "alive" | "clear";

const BUTTONS: [BulkAction, ReactNode, string?][] = [
  ["star", <><Star className="fill-current text-star" /> Do ulubionych</>],
  ["unstar", <><Star /> Z ulubionych</>],
  ["interesting", <><ThumbsUp /> Do ciekawych</>],
  ["applied", <><Check /> Aplikowałem</>],
  ["rejected", <><X /> Odrzuć</>],
  ["hidden", <><EyeOff /> Ukryj</>],
  ["new", <><RotateCcw /> Przywróć</>, "Przywróć status „nowa”"],
  ["alive", <><ShieldCheck /> Sprawdź aktualność</>, "Sprawdź teraz, czy zaznaczone oferty są aktualne"],
];

export function BulkBar({ count, busy, onAction }: { count: number; busy: boolean; onAction: (a: BulkAction) => void }) {
  return (
    <div role="toolbar" aria-label="Akcje na zaznaczonych"
      className="fixed bottom-5 left-1/2 z-30 flex max-w-[calc(100vw-1.5rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-1.5 rounded-xl border border-primary bg-card px-3 py-2 shadow-xl">
      <strong className="mr-1.5 text-sm">Zaznaczono: {count}</strong>
      {BUTTONS.map(([act, label, title]) => (
        <Button key={act} variant="outline" size="sm" title={title} disabled={busy} onClick={() => onAction(act)}>{label}</Button>
      ))}
      <Button variant="link" size="sm" onClick={() => onAction("clear")}>odznacz</Button>
    </div>
  );
}
