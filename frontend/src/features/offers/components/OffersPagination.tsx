import { ChevronLeft, ChevronRight } from "lucide-react";
import { Link } from "react-router";
import { buttonVariants } from "@/shared/components/ui/button";
import { Pagination, PaginationContent, PaginationEllipsis, PaginationItem } from "@/shared/components/ui/pagination";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/shared/components/ui/select";
import { offersPath, PAGE_SIZES } from "@/features/offers/filters/url";
import type { Filters, OffersPage, Paging } from "@/features/offers/types";
import { cn } from "@/shared/lib/utils";

/** Numery stron do pokazania: 1 … (bieżąca ±1) … ostatnia. */
export function pageNumbers(page: Paging["page"], pages: Paging["page"]): (Paging["page"] | "…")[] {
  const wanted = new Set([1, pages, page - 1, page, page + 1].filter((p) => p >= 1 && p <= pages));
  const sorted = [...wanted].sort((a, b) => a - b);
  return sorted.flatMap((p, i) => (i && p - sorted[i - 1] > 1 ? ["…" as const, p] : [p]));
}

interface Props {
  filters: Filters;
  paging: Paging;
  total: OffersPage["total"];
  onSizeChange: (size: Paging["size"]) => void;
}

/** Strony 1, 2, 3… jako linki routera (/offers/:tab?page=N) + wybór liczby ofert na stronie. */
export function OffersPagination({ filters, paging, total, onSizeChange }: Props) {
  const pages: Paging["page"] = Math.max(1, Math.ceil(total / paging.size));
  const href = (page: Paging["page"]) => offersPath(filters, { ...paging, page });
  const from = total ? (paging.page - 1) * paging.size + 1 : 0;
  const to = Math.min(total, paging.page * paging.size);
  const edge = (disabled: boolean) => cn(buttonVariants({ variant: "ghost" }), disabled && "pointer-events-none opacity-50");

  return (
    <footer className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm">
      <output className="text-muted-foreground">{total ? `${from}–${to} z ${total}` : "0 ofert"}</output>
      {pages > 1 && (
        <Pagination className="mx-0 w-auto" aria-label="Strony ofert">
          <PaginationContent>
            <PaginationItem>
              <Link to={href(Math.max(1, paging.page - 1))} className={edge(paging.page <= 1)}
                aria-disabled={paging.page <= 1} aria-label="Poprzednia strona">
                <ChevronLeft /> <span className="hidden sm:inline">Poprzednia</span>
              </Link>
            </PaginationItem>
            {pageNumbers(paging.page, pages).map((p, i) => (
              <PaginationItem key={`${p}-${i}`}>
                {p === "…" ? <PaginationEllipsis /> : (
                  <Link to={href(p)} aria-label={`Strona ${p}`} aria-current={p === paging.page ? "page" : undefined}
                    className={buttonVariants({ variant: p === paging.page ? "outline" : "ghost", size: "icon" })}>
                    {p}
                  </Link>
                )}
              </PaginationItem>
            ))}
            <PaginationItem>
              <Link to={href(Math.min(pages, paging.page + 1))} className={edge(paging.page >= pages)}
                aria-disabled={paging.page >= pages} aria-label="Następna strona">
                <span className="hidden sm:inline">Następna</span> <ChevronRight />
              </Link>
            </PaginationItem>
          </PaginationContent>
        </Pagination>
      )}
      <label className="flex items-center gap-2 text-muted-foreground">
        Na stronie
        <Select value={String(paging.size)} onValueChange={(v) => onSizeChange(Number(v))}>
          <SelectTrigger size="sm" aria-label="Ofert na stronie" className="bg-card"><SelectValue /></SelectTrigger>
          <SelectContent>
            {PAGE_SIZES.map((n) => <SelectItem key={n} value={String(n)}>{n}</SelectItem>)}
          </SelectContent>
        </Select>
      </label>
    </footer>
  );
}
