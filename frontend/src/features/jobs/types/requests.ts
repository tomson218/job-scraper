// Requests and responses of the background job API + handling their end in the UI.
import type { JobStatus } from '@/features/jobs/types/jobStatus';
import type { SourceInfo } from '@/features/meta/types/meta';

/** Body POST /api/scrape – optionally only the selected job boards. */
export interface StartScrapeBody {
	only?: SourceInfo['key'][];
}

/** Response of POST /api/scrape/stop. */
export interface StopJobResult {
	stopping: boolean;
}

/** Reactions to a background job (useJobFinished). */
export interface JobFinishedHandlers {
	/** on every read of a running job */
	onStart?: () => void;
	/** once – when the job finishes; `job` is the final status (stats, number of new offers) */
	onFinish: (job: JobStatus) => void;
}
