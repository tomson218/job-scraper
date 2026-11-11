import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Inbox, ListChecks, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/shared/components/ui/button";
import { Checkbox } from "@/shared/components/ui/checkbox";
import { useConfirm } from "@/shared/components/Confirm";
import { useStartAlive } from "@/features/jobs";
import { useMeta } from "@/features/meta";
import { useBulkUpdate, usePatchOffer } from "@/features/offers/api/mutations";
import { useOffers } from "@/features/offers/api/queries";
import { offersApi } from "@/features/offers/api/requests";
import { toParams } from "@/features/offers/filters/model";
import { STATUS_PL } from "@/features/offers/lib/format";
import type { BulkAction, CvMatch, Filters, Offer, OfferAction, OfferStatus } from "@/features/offers/types";
import { BulkBar } from "@/features/offers/components/BulkBar";
import { NoteDialog } from "@/features/offers/components/NoteDialog";
import { OfferItem } from "@/features/offers/components/OfferItem";

const DONE_MSG: Partial<Record<OfferStatus, string>> = {
  rejected: "Odrzucono", hidden: "Ukryto", applied: "Oznaczono jako aplikowałem", interesting: "Ciekawa", new: "Przywrócono",
};
/** Przy tylu ofertach przeniesienie do odrzuconych / ukrytych wymaga potwierdzenia. */
const CONFIRM_ABOVE = 20;

export function OfferList({ filters, onJobStarted }: { filters: Filters; onJobStarted: () => void }) {
  const confirm = useConfirm();
  const { data: meta } = useMeta();
  const q = useOffers(filters);
  const patch = usePatchOffer(filters);
  const bulk = useBulkUpdate();
  const alive = useStartAlive();

  const offers = useMemo(() => q.data?.pages.flatMap((p) => p.offers) ?? [], [q.data]);
  const total = q.data?.pages.at(-1)?.total ?? 0;

  // ------------------------------------------------ zaznaczanie
  // `selected` może zawierać też oferty spoza załadowanych stron („zaznacz wszystkie pasujące”).
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [allMatching, setAllMatching] = useState(false);
  const [loadingAll, setLoadingAll] = useState(false);
  const lastClicked = useRef<string | null>(null);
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

  const offersRef = useRef(offers);
  offersRef.current = offers;
  const onPick = useCallback((uid: string, on: boolean, shift: boolean) => {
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
      const r = await offersApi.matchingUids(toParams(filters));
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
        description: cv.has_file ? "Plik CV pobierzesz z listy „Aplikuj”." : "Ten profil nie ma wgranego pliku – dodasz go w Ustawieniach.",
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
      return alive.mutate(uids.slice(0, 2000), {
        onSuccess: (r) => {
          if (!r.started) return void toast.warning("Trwa już inne zadanie – spróbuj za chwilę");
          onJobStarted();
          toast(`Sprawdzam ${Math.min(uids.length, 2000)} ofert…`);
        },
      });
    }
    if (a.type === "move" && (a.status === "rejected" || a.status === "hidden") && uids.length > CONFIRM_ABOVE &&
        !(await confirm(`Przenieść ${uids.length} ofert do „${STATUS_PL[a.status]}”?`,
          allMatching ? "Dotyczy wszystkich ofert pasujących do filtrów, także niezaładowanych na liście." : undefined))) return;
    const body = a.type === "star" ? { starred: 1 } : a.type === "unstar" ? { starred: 0 } : { status: a.status };
    bulk.mutate({ ...body, uids }, {
      onSuccess: (r) => { toast.success(`Zmieniono ${r.updated} ofert`); clearSelection(); },
      onError: (e) => toast.error(e.message),
    });
  };

  // ------------------------------------------------ render
  const names = useMemo(() => Object.fromEntries((meta?.sources ?? []).map((s) => [s.key, s.name])), [meta]);
  const voiNames = useMemo(() => Object.fromEntries(meta?.voivodeships ?? []), [meta]);
  const contractNames = useMemo(() => Object.fromEntries(meta?.contracts ?? []), [meta]);
  const cvNames = useMemo(() => Object.fromEntries((meta?.cv_profiles ?? []).map((p) => [p.id, p.name])), [meta]);
  const lastSeen = meta?.last_seen_at ?? "";
  const n = selected.size;
  const loadedSelected = offers.filter((o) => selected.has(o.uid)).length;
  const allLoadedSelected = offers.length > 0 && loadedSelected === offers.length;

  return (
    <main className="mx-auto max-w-6xl px-4 pt-1 pb-24 sm:px-7" aria-busy={q.isFetching}>
      <section aria-labelledby="offers-heading">
        <header className="flex flex-wrap items-center justify-between gap-2 px-0.5 py-2.5 text-sm">
          <h2 id="offers-heading" className="sr-only">Oferty</h2>
          <label className="flex items-center gap-2">
            <Checkbox aria-label="Zaznacz wszystkie widoczne"
              checked={allLoadedSelected ? true : loadedSelected > 0 ? "indeterminate" : false}
              onCheckedChange={(v) => {
                setAllMatching(false);
                setSelected(v === true ? new Set(offers.map((o) => o.uid)) : new Set());
              }} />
            <output className="text-muted-foreground">
              {total ? `${total} ofert` + (offers.length < total ? ` (pokazano ${offers.length})` : "") : ""}
            </output>
            {q.isFetching && !q.isFetchingNextPage && <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-label="odświeżam" />}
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

        {q.hasNextPage && (
          <footer className="mt-4 flex justify-center">
            <Button variant="outline" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
              {q.isFetchingNextPage && <Loader2 className="animate-spin" />} Pokaż więcej
            </Button>
          </footer>
        )}
      </section>

      {n > 0 && <BulkBar count={n} allMatching={allMatching} busy={bulk.isPending} onAction={onBulk} />}
      <NoteDialog offer={noteFor} filters={filters} onClose={() => setNoteFor(null)} />
    </main>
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
