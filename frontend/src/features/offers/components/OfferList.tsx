import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Inbox, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useConfirm } from "@/components/Confirm";
import { useStartAlive } from "@/features/jobs";
import { useMeta } from "@/features/meta";
import { useBulkUpdate, usePatchOffer } from "../api/mutations";
import { useOffers } from "../api/queries";
import { toParams, type Filters } from "../filters/model";
import { STATUS_PL } from "../lib/format";
import type { Offer, OfferStatus } from "../types";
import { BulkBar, type BulkAction } from "./BulkBar";
import { NoteDialog } from "./NoteDialog";
import { OfferItem, type OfferAction } from "./OfferItem";

const DONE_MSG: Partial<Record<OfferStatus, string>> = {
  rejected: "Odrzucono", hidden: "Ukryto", applied: "Oznaczono jako aplikowałem", interesting: "Ciekawa", new: "Przywrócono",
};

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
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const lastClicked = useRef<string | null>(null);
  const paramsKey = toParams(filters).toString();
  useEffect(() => setSelected(new Set()), [paramsKey]);
  // usuń z zaznaczenia oferty, których już nie ma na liście
  useEffect(() => {
    setSelected((s) => {
      const visible = new Set(offers.map((o) => o.uid));
      const next = new Set([...s].filter((u) => visible.has(u)));
      return next.size === s.size ? s : next;
    });
  }, [offers]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector('[role="dialog"],[role="alertdialog"]')) setSelected(new Set());
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const offersRef = useRef(offers);
  offersRef.current = offers;
  const onPick = useCallback((uid: string, on: boolean, shift: boolean) => {
    const uids = offersRef.current.map((o) => o.uid);
    const last = lastClicked.current; // odczyt przed setState – updater wykonuje się później
    const range = shift && last && uids.includes(last)
      ? uids.slice(Math.min(uids.indexOf(last), uids.indexOf(uid)), Math.max(uids.indexOf(last), uids.indexOf(uid)) + 1)
      : [uid];
    lastClicked.current = uid;
    setSelected((prev) => {
      const next = new Set(prev);
      for (const u of range) on ? next.add(u) : next.delete(u);
      return next;
    });
  }, []);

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

  // ------------------------------------------------ akcje grupowe
  const runBulk = (uids: string[], body: { status?: OfferStatus; starred?: number }) =>
    bulk.mutate({ ...body, uids }, {
      onSuccess: (r) => { toast.success(`Zmieniono ${r.updated} ofert`); setSelected(new Set()); },
      onError: (e) => toast.error(e.message),
    });

  const onBulk = async (act: BulkAction) => {
    const uids = [...selected];
    if (act === "clear") return setSelected(new Set());
    if (!uids.length) return;
    if (act === "alive") {
      return alive.mutate(uids, {
        onSuccess: (r) => {
          if (!r.started) return void toast.warning("Trwa już inne zadanie – spróbuj za chwilę");
          onJobStarted();
          toast(`Sprawdzam ${uids.length} ofert…`);
        },
      });
    }
    if ((act === "rejected" || act === "hidden") && uids.length > 20 &&
        !(await confirm(`Oznaczyć ${uids.length} zaznaczonych ofert jako „${STATUS_PL[act]}”?`))) return;
    runBulk(uids, act === "star" ? { starred: 1 } : act === "unstar" ? { starred: 0 } : { status: act });
  };

  const allVisible = async (status: "hidden" | "rejected") => {
    if (!offers.length) return;
    if (!(await confirm(`Oznaczyć ${offers.length} widocznych ofert jako „${STATUS_PL[status]}”?`,
      "Dotyczy wszystkich ofert załadowanych na liście."))) return;
    runBulk(offers.map((o) => o.uid), { status });
  };

  // ------------------------------------------------ render
  const names = useMemo(() => Object.fromEntries((meta?.sources ?? []).map((s) => [s.key, s.name])), [meta]);
  const voiNames = useMemo(() => Object.fromEntries(meta?.voivodeships ?? []), [meta]);
  const contractNames = useMemo(() => Object.fromEntries(meta?.contracts ?? []), [meta]);
  const lastSeen = meta?.last_seen_at ?? "";
  const n = selected.size;

  return (
    <main className="mx-auto max-w-6xl px-4 pt-1 pb-24 sm:px-7" aria-busy={q.isFetching}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 py-2.5 text-sm">
        <label className="flex items-center gap-2">
          <Checkbox aria-label="Zaznacz wszystkie widoczne"
            checked={n > 0 && n >= offers.length ? true : n > 0 ? "indeterminate" : false}
            onCheckedChange={(v) => setSelected(v === true ? new Set(offers.map((o) => o.uid)) : new Set())} />
          <span className="text-muted-foreground">
            {total ? `${total} ofert` + (offers.length < total ? ` (pokazano ${offers.length})` : "") : ""}
          </span>
          {q.isFetching && !q.isFetchingNextPage && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
        </label>
        <span className="flex items-center gap-1">
          <span className="text-muted-foreground">Wszystkie widoczne:</span>
          <Button variant="link" size="sm" className="h-auto px-1" onClick={() => allVisible("hidden")}>ukryj</Button>
          <Button variant="link" size="sm" className="h-auto px-1" onClick={() => allVisible("rejected")}>odrzuć</Button>
        </span>
      </div>

      {q.isError && <Empty title="Błąd">Nie udało się pobrać ofert: {q.error.message}</Empty>}

      <ol className="grid gap-2">
        {offers.map((o) => (
          <OfferItem key={o.uid} offer={o} selected={selected.has(o.uid)}
            isNew={o.status === "new" && (!lastSeen || o.first_seen > lastSeen)}
            showProfileName={filters.cv === "best"} sourceNames={names} voiNames={voiNames} contractNames={contractNames}
            onPick={onPick} onAction={onAction} />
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
        <div className="mt-4 flex justify-center">
          <Button variant="outline" disabled={q.isFetchingNextPage} onClick={() => q.fetchNextPage()}>
            {q.isFetchingNextPage && <Loader2 className="animate-spin" />} Pokaż więcej
          </Button>
        </div>
      )}

      {n > 0 && <BulkBar count={n} busy={bulk.isPending} onAction={onBulk} />}
      <NoteDialog offer={noteFor} filters={filters} onClose={() => setNoteFor(null)} />
    </main>
  );
}

function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-1.5 px-3 py-16 text-center text-muted-foreground">
      <Inbox className="mb-2 size-8" />
      <h2 className="text-lg font-semibold text-foreground">{title}</h2>
      <p>{children}</p>
    </div>
  );
}
