import { useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/shared/components/ui/button";
import { Progress as ProgressBar } from "@/shared/components/ui/progress";
import { useMeta, type Meta } from "@/features/meta";
import { useStopJob } from "@/features/jobs/api/mutations/useStopJob";
import { useJobStatus } from "@/features/jobs/api/queries/useJobStatus";
import type { JobStatus } from "@/features/jobs/types";

function summary(s: JobStatus, meta?: Meta): string {
  const names = Object.fromEntries((meta?.sources ?? []).map((x) => [x.key, x.name]));
  const stats = Object.entries(s.stats ?? {});
  const nw = stats.reduce((a, [, x]) => a + (x.new ?? 0), 0);
  const errs = stats.filter(([, x]) => x.error).map(([k]) => names[k] ?? k);
  const al = s.alive ?? {};
  const parts: string[] = [];
  if (stats.length) parts.push(`${nw} nowych ofert`);
  if (al.checked) parts.push(`sprawdzono ${al.checked}, nieaktualnych ${al.dead}`);
  if (errs.length) parts.push(`problemy: ${errs.join(", ")}`);
  return "Gotowe" + (parts.length ? " – " + parts.join(" · ") : "");
}

/** Pasek postępu pobierania / sprawdzania aktualności + log. */
export function JobProgress() {
  const { data: s } = useJobStatus();
  const { data: meta } = useMeta();
  const stop = useStopJob();
  const [showLog, setShowLog] = useState<boolean>(false);
  const logRef = useRef<HTMLPreElement>(null);
  const atBottom = useRef<boolean>(true); // czy log jest przewinięty na dół (wtedy dokleja się automatycznie)

  const logText = (s?.log ?? []).join("\n");
  useLayoutEffect(() => {
    const l = logRef.current;
    if (l && atBottom.current) l.scrollTop = l.scrollHeight;
  }, [logText, showLog]);

  if (!s) return null;
  const isAlive = s.phase === "alive";
  const title = s.running
    ? isAlive ? "Sprawdzam, czy oferty są aktualne…" : s.current ? `Pobieram: ${s.current}` : "Uruchamiam…"
    : summary(s, meta);
  const count = s.running && s.total ? `${s.done ?? 0}/${s.total} ${isAlive ? "ofert" : "portali"}` : "";
  const pct = s.total ? Math.round(((s.done ?? 0) / s.total) * 100) : 4;

  return (
    <section className="mx-auto max-w-6xl px-4 pb-3 sm:px-7" aria-live="polite" aria-label="Postęp zadania">
      <header className="flex flex-wrap items-baseline gap-3">
        <h2 className="text-sm font-semibold">{title}</h2>
        <output className="text-sm text-muted-foreground">{count}</output>
        <Button variant="link" size="sm" className="h-auto p-0" onClick={() => setShowLog((v) => !v)}>
          {showLog ? "ukryj log" : "pokaż log"}
        </Button>
        {s.running && (
          <Button variant="link" size="sm" className="h-auto p-0 text-destructive" disabled={stop.isPending}
            onClick={() => stop.mutate(undefined, { onSuccess: () => toast("Zatrzymuję po bieżącym zapytaniu…") })}>
            zatrzymaj
          </Button>
        )}
      </header>
      <ProgressBar value={pct} className="mt-2 h-1.5" />
      {showLog && (
        <pre ref={logRef}
          className="mt-2.5 max-h-64 overflow-auto rounded-lg border bg-card p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap"
          onScroll={(e) => {
            const l = e.currentTarget;
            atBottom.current = l.scrollTop + l.clientHeight >= l.scrollHeight - 20;
          }}>
          {logText}
        </pre>
      )}
    </section>
  );
}
