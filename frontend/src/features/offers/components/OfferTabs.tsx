import type { ReactNode } from "react";
import { Star } from "lucide-react";
import { NavLink } from "react-router";
import { useMeta } from "@/features/meta";
import { useFreshCount } from "@/features/offers/api/queries/useFreshCount";
import { offersPath } from "@/features/offers/filters/url";
import type { Filters, Tab } from "@/features/offers/types";
import { cn } from "@/shared/lib/utils";

const TABS: [Tab, ReactNode][] = [
  ["fresh", "Nowe"], ["active", "Do przejrzenia"],
  ["starred", <><Star className="size-3.5" aria-hidden="true" /> Ulubione</>],
  ["interesting", "Ciekawe"], ["applied", "Aplikowałem"], ["rejected", "Odrzucone"], ["hidden", "Ukryte"], ["all", "Wszystkie"],
];

/** Sekcje ofert jako linki (/offers/:tab) – filtry zostają, strona wraca na 1. */
export function OfferTabs({ filters }: { filters: Filters }) {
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
    <nav aria-label="Sekcje ofert" className="border-b">
      <ul className="flex gap-1 overflow-x-auto">
        {TABS.map(([tab, label]) => (
          <li key={tab} className="flex-none">
            <NavLink to={offersPath({ ...filters, status: tab })} data-status={tab}
              className={({ isActive }) => cn(
                "-mb-px inline-flex items-center gap-1 border-b-2 border-transparent px-3 py-2 text-sm text-muted-foreground hover:text-foreground",
                isActive && "border-primary font-semibold text-foreground")}>
              {label}
              {!!counts[tab] && (
                <span className={cn("ml-1 text-xs font-normal text-muted-foreground tabular-nums",
                  tab === "fresh" && "rounded-full bg-primary px-1.5 text-primary-foreground")}>
                  {counts[tab]}
                </span>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
