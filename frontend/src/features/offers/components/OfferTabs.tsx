import type { ReactNode } from "react";
import { Star } from "lucide-react";
import { Tabs as TabsRoot, TabsList, TabsTrigger } from "@/shared/components/ui/tabs";
import { useMeta } from "@/features/meta";
import { cn } from "@/shared/lib/utils";
import { useFreshCount } from "@/features/offers/api/queries";
import type { Tab } from "@/features/offers/types";

const TABS: [Tab, ReactNode][] = [
  ["fresh", "Nowe"], ["active", "Do przejrzenia"],
  ["starred", <><Star className="size-3.5" /> Ulubione</>],
  ["interesting", "Ciekawe"], ["applied", "Aplikowałem"], ["rejected", "Odrzucone"], ["hidden", "Ukryte"], ["all", "Wszystkie"],
];

/** Zakładki statusów z licznikami. */
export function OfferTabs({ value, onChange }: { value: Tab; onChange: (t: Tab) => void }) {
  const st = useMeta().data?.stats;
  const fresh = useFreshCount().data;
  const bs = st?.by_status ?? {};
  const counts: Record<Tab, number | undefined> = {
    fresh,
    active: st ? st.total - (bs.rejected ?? 0) - (bs.hidden ?? 0) : undefined,
    starred: st?.starred,
    interesting: bs.interesting, applied: bs.applied, rejected: bs.rejected, hidden: bs.hidden,
    all: st?.total,
  };
  return (
    <nav aria-label="Sekcje ofert" className="mx-auto max-w-6xl border-b px-4 sm:px-7">
    <TabsRoot value={value} onValueChange={(v) => onChange(v as Tab)}>
      <TabsList variant="line" className="h-auto w-full justify-start overflow-x-auto">
        {TABS.map(([k, label]) => (
          <TabsTrigger key={k} value={k} data-status={k} className="flex-none px-3 py-2">
            {label}
            {!!counts[k] && (
              <span className={cn("ml-1 text-xs font-normal text-muted-foreground tabular-nums",
                k === "fresh" && "rounded-full bg-primary px-1.5 text-primary-foreground")}>
                {counts[k]}
              </span>
            )}
          </TabsTrigger>
        ))}
      </TabsList>
    </TabsRoot>
    </nav>
  );
}
