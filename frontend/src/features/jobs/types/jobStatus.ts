// Zadania w tle: pobieranie ofert i sprawdzanie aktualności.
import type { SourceStat } from "@/features/meta/types/stats";

export type JobPhase = "scrape" | "alive";

/** GET /api/scrape/status */
export interface JobStatus {
  running: boolean;
  phase?: JobPhase | "";
  /** portal pobierany w tej chwili */
  current?: string;
  done?: number;
  total?: number;
  stats?: Record<string, SourceStat>;
  alive?: { checked?: number; dead?: number };
  /** ostatnie linie logu */
  log?: string[];
  /** początek bieżącego / ostatniego zadania (ISO 8601) */
  started?: string;
}

/** Odpowiedź na POST /api/scrape i /api/alive: status + czy zadanie wystartowało (false = trwa inne). */
export type JobStartResult = Omit<JobStatus, "started"> & { started: boolean };
