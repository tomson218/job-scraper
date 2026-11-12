// Zapytania i odpowiedzi API zadań w tle + obsługa ich końca w UI.
import type { JobStatus } from "@/features/jobs/types/jobStatus";
import type { SourceInfo } from "@/features/meta/types/meta";

/** Body POST /api/scrape – opcjonalnie tylko wybrane portale. */
export interface StartScrapeBody {
  only?: SourceInfo["key"][];
}

/** Odpowiedź POST /api/scrape/stop. */
export interface StopJobResult {
  stopping: boolean;
}

/** Reakcje na zadanie w tle (useJobFinished). */
export interface JobFinishedHandlers {
  /** przy każdym odczycie trwającego zadania */
  onStart?: () => void;
  /** raz – gdy zadanie się zakończy; `job` to końcowy status (statystyki, liczba nowych ofert) */
  onFinish: (job: JobStatus) => void;
}
