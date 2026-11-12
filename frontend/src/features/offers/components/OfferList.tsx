import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Inbox, ListChecks, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { useConfirm } from "@/shared/components/Confirm";
import { MAX_ALIVE_UIDS, useStartAlive } from "@/features/jobs/api/mutations/useStartAlive";
import { useMeta } from "@/features/meta";
import { useBulkUpdate } from "@/features/offers/api/mutations/useBulkUpdate";
import { usePatchOffer } from "@/features/offers/api/mutations/usePatchOffer";
import { useFetchMatchingUids } from "@/features/offers/api/queries/useMatchingUids";
import { useOffers } from "@/features/offers/api/queries/useOffers";
import { toParams } from "@/features/offers/filters/model";
import { STATUS_PL } from "@/features/offers/lib/format";
import type { BulkAction, CvMatch, CvNames, Filters, LabelNames, Offer, OfferAction, OfferPickHandler, OfferSelection, OfferStatus, OffersPage, Paging, PagingUpdate, SourceNames } from "@/features/offers/types";
import { BulkBar } from "@/features/offers/components/BulkBar";
import { NoteDialog } from "@/features/offers/components/NoteDialog";
import { OfferItem } from "@/features/offers/components/OfferItem";
import { OffersPagination } from "@/features/offers/components/OffersPagination";

const DONE_MSG: Partial<Record<OfferStatus, string>> = {
  rejected: "Odrzucono", hidden: "Ukryto", applied: "Oznaczono jako aplikowałem", interesting: "Ciekawa", new: "Przywrócono",
};
/** Przy tylu ofertach przeniesienie do odrzuconych / ukrytych wymaga potwierdzenia. */
const CONFIRM_ABOVE = 20;

interface Props {
  filters: Filters;
  paging: Paging;
  setPaging: PagingUpdate;
}

/** Strona ofert + zaznaczanie (także „wszystkie pasujące” – ze wszystkich stron) i akcje grupowe. */
export function OfferList({ filters, paging, setPaging }: Props) {
  const confirm = useConfirm();
  const { data: meta } = useMeta();
  const q = useOffers(filters, paging);
  const patch = usePatchOffer(filters, paging);
  const bulk = useBulkUpdate();
  const alive = useStartAlive();
  const fetchMatchingUids = useFetchMatchingUids();

  const offers = useMemo<Offer[]>(() => q.data?.offers ?? [], [q.data]);
  const total: OffersPage["total"] = q.data?.total ?? 0;
  const pages: Paging["page"] = Math.max(1, Math.ceil(total / paging.size));

  // strona poza zakresem (np. po przeniesieniu ofert z ostatniej strony) -> ostatnia istniejąca
  useEffect(() => {
    if (q.isSuccess && !q.isPlaceholderData && paging.page > pages) setPaging({ page: pages });
  }, [q.isSuccess, q.isPlaceholderData, paging.page, pages, setPaging]);

  // ------------------------------------------------ zaznaczanie
  // `selected` może zawierać oferty z wielu stron („zaznacz wszystkie pasujące”); zmiana strony go nie czyści,
  // zmiana filtrów – tak (paramsKey nie zawiera numeru strony).
  const [selected, setSelected] = useState<OfferSelection>(new Set());
  /** zaznaczono „wszystkie pasujące do filtrów” (z serwera, ze wszystkich stron) */
  const [allMatching, setAllMatching] = useState<boolean>(false);
  const [loadingAll, setLoadingAll] = useState<boolean>(false);
  const lastClicked = useRef<Offer["uid"] | null>(null);
  const paramsKey = toParams(filters).toString();
  const clearSelection = useCallback(() => { setSelected(new Set()); setAllMatching(false); }, []);
  useEffect(clearSelection, [paramsKey, clearSelection]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector('[role="dialog"],[role="alertdialog"]')) clearSelection();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [clearSelection]);

  const offersRef = useRef<Offer[]>(offers);
  offersRef.current = offers;
  const onPick = useCallback<OfferPickHandler>((uid, on, shift) => {
    const uids = offersRef.current.map((o) => o.uid);
    const last = lastClicked.current; // odczyt przed setState – updater wykonuje się później
    const range = shift && last && uids.includes(last)
      ? uids.slice(Math.min(uids.indexOf(last), uids.indexOf(uid)), Math.max(uids.indexOf(last), uids.indexOf(uid)) + 1)
      : [uid];
    lastClicked.current = uid;
    setAllMatching(false);
    setSelected((prev) => {
      const next = new Set(prev);
      for (const u of range) on ? next.add(u) : next.delete(u);
      return next;
    });
  }, []);

  const selectAllMatching = async () => {
    setLoadingAll(true);
    try {
      const r = await fetchMatchingUids(filters);
      setSelected(new Set(r.uids));
      setAllMatching(true);
    } catch (e) {
      toast.error("Nie udało się pobrać listy ofert: " + (e as Error).message);
    } finally {
      setLoadingAll(false);
    }
  };

  // ------------------------------------------------ akcje na pojedynczej ofercie
  const [noteFor, setNoteFor] = useState<Offer | null>(null);
  const patchMutate = patch.mutate;
  const onAction = useCallback((o: Offer, act: OfferAction) => {
    if (act === "note") return setNoteFor(o);
    const body = act === "star" ? { starred: o.starred ? 0 : 1 } : { status: (o.status === act ? "new" : act) as OfferStatus };
    patchMutate({ uid: o.uid, patch: body }, {
      onSuccess: () => { if (body.status) toast.success(DONE_MSG[body.status] ?? "Zapisano"); },
      onError: (e) => toast.error("Nie zapisano: " + e.message),
    });
  }, [patchMutate]);

  const onApply = useCallback((o: Offer, cv: CvMatch) => {
    window.open(o.url, "_blank", "noopener,noreferrer");
    patchMutate({ uid: o.uid, patch: { status: "applied", applied_cv: cv.profile } }, {
      onSuccess: () => toast.success(`Aplikowano z CV „${cv.profile_name}”`, {
        description: cv.has_file ? "Plik CV pobierzesz z listy „Aplikuj”." : "Ten profil nie ma wgranego pliku – dodasz go w „Moje CV”.",
      }),
      onError: (e) => toast.error("Nie zapisano: " + e.message),
    });
  }, [patchMutate]);

  // ------------------------------------------------ akcje grupowe
  const onBulk = async (a: BulkAction) => {
    const uids = [...selected];
    if (a.type === "clear") return clearSelection();
    if (!uids.length) return;
    if (a.type === "alive") {
      return alive.mutate(uids, {
        onSuccess: (r) => {
          if (!r.started) return void toast.warning("Trwa już inne zadanie – spróbuj za chwilę");
          toast(`Sprawdzam ${Math.min(uids.length, MAX_ALIVE_UIDS)} ofert…`);
        },
      });
    }
    if (a.type === "move" && (a.status === "rejected" || a.status === "hidden") && uids.length > CONFIRM_ABOVE &&
        !(await confirm(`Przenieść ${uids.length} ofert do „${STATUS_PL[a.status]}”?`,
          allMatching ? "Dotyczy wszystkich ofert pasujących do filtrów, także z innych stron." : undefined))) return;
    const body = a.type === "star" ? { starred: 1 } : a.type === "unstar" ? { starred: 0 } : { status: a.status };
    bulk.mutate({ ...body, uids }, {
      onSuccess: (r) => { toast.success(`Zmieniono ${r.updated} ofert`); clearSelection(); },
      onError: (e) => toast.error(e.message),
    });
  };

  // ------------------------------------------------ render
  const names = useMemo<SourceNames>(() => Object.fromEntries((meta?.sources ?? []).map((s) => [s.key, s.name])), [meta]);
  const voiNames = useMemo<LabelNames>(() => Object.fromEntries(meta?.voivodeships ?? []), [meta]);
  const contractNames = useMemo<LabelNames>(() => Object.fromEntries(meta?.contracts ?? []), [meta]);
  const cvNames = useMemo<CvNames>(() => Object.fromEntries((meta?.cv_profiles ?? []).map((p) => [p.id, p.name])), [meta]);
  const lastSeen = meta?.last_seen_at ?? "";
  const n = selected.size;
  const loadedSelected = offers.filter((o) => selected.has(o.uid)).length;
  const allLoadedSelected = offers.length > 0 && loadedSelected === offers.length;

  return (
    <>
      <section aria-labelledby="offers-heading" aria-busy={q.isFetching}>
        <header className="flex flex-wrap items-center justify-between gap-2 px-0.5 py-2.5 text-sm">
          <h2 id="offers-heading" className="sr-only">Oferty</h2>
          <label className="flex items-center gap-2">
            <Checkbox aria-label="Zaznacz wszystkie na tej stronie"
              checked={allLoadedSelected ? true : loadedSelected > 0 ? "indeterminate" : false}
              onCheckedChange={(v) => {
                setAllMatching(false);
                setSelected(v === true ? new Set(offers.map((o) => o.uid)) : new Set());
              }} />
            <output className="text-muted-foreground">
              {total ? `${total} ofert` + (pages > 1 ? ` · strona ${Math.min(paging.page, pages)} z ${pages}` : "") : ""}
            </output>
            {q.isFetching && <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-label="odświeżam" />}
          </label>
          {total > 0 && !allMatching && (
            <Button variant="link" size="sm" className="h-auto px-1" disabled={loadingAll} onClick={selectAllMatching}>
              {loadingAll ? <Loader2 className="animate-spin" /> : <ListChecks />} Zaznacz wszystkie pasujące do filtrów ({total})
            </Button>
          )}
        </header>

        {q.isError && <Empty title="Błąd">Nie udało się pobrać ofert: {q.error.message}</Empty>}

        <ol className="grid gap-2">
          {offers.map((o) => (
            <OfferItem key={o.uid} offer={o} selected={selected.has(o.uid)}
              isNew={o.status === "new" && (!lastSeen || o.first_seen > lastSeen)}
              showProfileName={filters.cv === "best"} sourceNames={names} voiNames={voiNames} contractNames={contractNames}
              cvNames={cvNames} onPick={onPick} onAction={onAction} onApply={onApply} />
          ))}
        </ol>

        {q.isSuccess && !total && (
          <Empty title="Pusto">
            {meta?.stats.total
              ? "Nic nie pasuje do filtrów. Spróbuj wyczyścić filtry albo przejdź do innej zakładki."
              : <>Kliknij <b>Pobierz nowe oferty</b>, żeby zebrać oferty ze wszystkich portali.</>}
          </Empty>
        )}

        {total > 0 && (
          <OffersPagination filters={filters} paging={paging} total={total} onSizeChange={(size) => setPaging({ size })} />
        )}
      </section>

      {n > 0 && <BulkBar count={n} allMatching={allMatching} busy={bulk.isPending} onAction={onBulk} />}
      <NoteDialog offer={noteFor} filters={filters} paging={paging} onClose={() => setNoteFor(null)} />
    </>
  );
}

function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col items-center gap-1.5 px-3 py-16 text-center text-muted-foreground">
      <Inbox className="mb-2 size-8" aria-hidden="true" />
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      <p>{children}</p>
    </section>
  );
}
