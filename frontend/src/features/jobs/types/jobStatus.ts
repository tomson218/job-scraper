// Zadania w tle: pobieranie ofert i sprawdzanie aktualności (GET /api/scrape/status).
import type { SourceStat } from "@/features/meta/types/stats";

export type JobPhase = "scrape" | "alive";

export interface JobStatus {
  running: boolean;
  phase?: JobPhase | "";
  current?: string;
  done?: number;
  total?: number;
  stats?: Record<string, SourceStat>;
  alive?: { checked?: number; dead?: number };
  log?: string[];
  /** tylko w odpowiedzi na POST /api/scrape i /api/alive */
  started?: boolean;
}
