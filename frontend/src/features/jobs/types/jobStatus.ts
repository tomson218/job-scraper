// Background jobs: scraping offers and checking liveness.
import type { SourceStat } from '@/features/meta/types/stats';

export type JobPhase = 'scrape' | 'alive' | 'travel';

/** GET /api/scrape/status */
export interface JobStatus {
	running: boolean;
	phase?: JobPhase | '';
	/** job board being scraped right now */
	current?: string;
	done?: number;
	total?: number;
	stats?: Record<string, SourceStat>;
	alive?: { checked?: number; dead?: number };
	travel?: { checked?: number; with_route?: number };
	/** last log lines */
	log?: string[];
	/** start of the current / last job (ISO 8601) */
	started?: string;
}

/** Response of POST /api/scrape and /api/alive: status + whether the job started (false = another one is running). */
export type JobStartResult = Omit<JobStatus, 'started'> & { started: boolean };
