import { BriefcaseBusiness, CheckCheck, Download, RefreshCw, Settings, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/shared/components/ui/button";
import { useJobStatus, useStartAlive, useStartScrape } from "@/features/jobs";
import { useMeta } from "@/features/meta";
import { useMarkSeen } from "@/features/offers";
import { ago } from "@/shared/lib/format";

interface Props {
  excelHref: string;
  onOpenSettings: () => void;
  onJobStarted: () => void;
}

export function Header({ excelHref, onOpenSettings, onJobStarted }: Props) {
  const { data: meta, isError } = useMeta();
  const running = !!useJobStatus().data?.running;
  const seen = useMarkSeen();
  const scrape = useStartScrape();
  const alive = useStartAlive();

  const st = meta?.stats;
  const run = meta?.runs?.[0];
  const subtitle = isError ? "Brak połączenia z serwerem"
    : !st ? "ładowanie…"
    : st.total
      ? `${st.total} ofert w bazie` + (st.variants ? ` (+${st.variants} zwiniętych duplikatów)` : "") +
        ` · ostatnie pobranie ${run ? ago(run.finished) : "—"}` + (st.dead ? ` · ${st.dead} prawdopodobnie nieaktualnych` : "")
      : "Baza jest pusta – zacznij od pobrania ofert";

  return (
    <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 pt-5 pb-3 sm:px-7">
      <hgroup className="flex items-center gap-3">
        <span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm" aria-hidden="true">
          <BriefcaseBusiness className="size-5" />
        </span>
        <span>
          <h1 className="text-xl font-semibold tracking-tight">Oferty pracy</h1>
          <p className="text-sm text-muted-foreground" aria-live="polite">{subtitle}</p>
        </span>
      </hgroup>
      <nav className="flex flex-wrap gap-2" aria-label="Akcje panelu">
        <Button variant="outline" disabled={seen.isPending}
          title="Wszystko, co teraz widzisz, przestanie być oznaczone jako nowe"
          onClick={() => seen.mutate(undefined, { onSuccess: () => toast.success("Wszystko oznaczone jako przejrzane") })}>
          <CheckCheck /> Oznacz jako przejrzane
        </Button>
        <Button variant="outline" asChild>
          <a href={excelHref} title="Pobierz aktualnie przefiltrowaną listę jako .xlsx"><Download /> Excel</a>
        </Button>
        <Button variant="outline" disabled={running || alive.isPending}
          title="Sprawdza na portalach, czy zapisane oferty wciąż wiszą (404 / przekierowanie / „oferta wygasła”)"
          onClick={() => alive.mutate(undefined, {
            onSuccess: (r) => {
              if (!r.started) return void toast.warning(r.running ? "Trwa już pobieranie – aktualność sprawdzi się po nim" : "Nie udało się uruchomić");
              onJobStarted();
            },
            onError: (e) => toast.error(e.message),
          })}>
          <ShieldCheck /> Sprawdź aktualność
        </Button>
        <Button variant="outline" onClick={onOpenSettings}><Settings /> Ustawienia</Button>
        <Button disabled={running || scrape.isPending}
          onClick={() => scrape.mutate(undefined, {
            onSuccess: (r) => (r.started || r.running ? onJobStarted() : toast.error("Nie udało się uruchomić")),
            onError: (e) => toast.error(e.message),
          })}>
          <RefreshCw className={running ? "animate-spin" : ""} /> Pobierz nowe oferty
        </Button>
      </nav>
    </header>
  );
}
