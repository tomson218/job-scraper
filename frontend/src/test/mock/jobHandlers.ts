// Backend mock: background jobs – every status read while running advances the progress.
import { http, HttpResponse } from 'msw';
import type { JobStatus } from '@/features/jobs/types/jobStatus';
import { api, db } from '@/test/mockDb';
import { idleJob } from '@/test/fixtures';

function startJob(job: JobStatus) {
	if (db.job.running) return HttpResponse.json({ ...db.job, started: false });
	db.job = job;
	return HttpResponse.json({ ...db.job, started: true });
}

export const jobHandlers = [
	http.get(api('/scrape/status'), () => {
		if (db.job.running) {
			const done = (db.job.done ?? 0) + 1;
			db.job = done >= (db.job.total ?? 0) ? { ...db.job, done, running: false } : { ...db.job, done };
		}
		return HttpResponse.json(db.job);
	}),
	http.post(api('/scrape'), async ({ request }) => {
		const { only } = (await request.json()) as { only?: string[] };
		const total = only?.length ?? 2;
		return startJob({
			...idleJob,
			running: true,
			phase: 'scrape',
			done: 0,
			total,
			current: 'justjoin.it',
			stats: { justjoin: { found: 10, new: 2 } },
		});
	}),
	http.post(api('/alive'), async ({ request }) => {
		const { uids } = (await request.json()) as { uids?: string[] };
		db.lastAliveUids = uids;
		return startJob({
			...idleJob,
			running: true,
			phase: 'alive',
			done: 0,
			total: uids?.length ?? db.offers.length,
		});
	}),
	http.post(api('/travel'), () =>
		startJob({ ...idleJob, running: true, phase: 'travel', done: 0, total: db.offers.length }),
	),
	http.post(api('/scrape/stop'), () => {
		db.job = { ...db.job, running: false };
		return HttpResponse.json({ stopping: true });
	}),
];
