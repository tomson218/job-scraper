import { useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { Progress as ProgressBar } from '@/shared/components/ui/progress';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import type { Meta } from '@/features/meta/types/meta';
import { useStopJob } from '@/features/jobs/api/mutations/useStopJob';
import { useJobStatus } from '@/features/jobs/api/queries/useJobStatus';
import type { JobStatus } from '@/features/jobs/types/jobStatus';
import { countOf } from '@/shared/common/countOf';

function summary(s: JobStatus, meta?: Meta): string {
	const names = Object.fromEntries((meta?.sources ?? []).map(x => [x.key, x.name]));
	const stats = Object.entries(s.stats ?? {});
	const nw = stats.reduce((a, [, x]) => a + (x.new ?? 0), 0);
	const errs = stats.filter(([, x]) => x.error).map(([k]) => names[k] ?? k);
	const al = s.alive ?? {};
	const parts: string[] = [];
	if (stats.length) parts.push(countOf(nw, 'new offer'));
	if (al.checked) parts.push(`checked ${al.checked}, expired ${al.dead}`);
	if (s.travel?.checked) parts.push(`commute computed for ${countOf(s.travel.checked, 'offer')}`);
	if (errs.length) parts.push(`problems: ${errs.join(', ')}`);
	return 'Done' + (parts.length ? ' – ' + parts.join(' · ') : '');
}

const PHASE_TITLES: Partial<Record<NonNullable<JobStatus['phase']>, string>> = {
	alive: 'Checking whether offers are still online…',
	travel: 'Computing distance and driving time…',
};
const isScrapePhase = (s: JobStatus) => !s.phase || s.phase === 'scrape';

/** Bar title: the phase of the running job or the summary of a finished one. */
function jobTitle(s: JobStatus, meta?: Meta): string {
	if (!s.running) return summary(s, meta);
	const phaseTitle = PHASE_TITLES[s.phase || 'scrape'];
	if (phaseTitle) return phaseTitle;
	return s.current ? `Fetching: ${s.current}` : 'Starting…';
}

/** Progress bar of scraping / liveness check + log. */
export function JobProgress() {
	const { data: s } = useJobStatus();
	const { data: meta } = useMeta();
	const stop = useStopJob();
	const [showLog, setShowLog] = useState<boolean>(false);
	const logRef = useRef<HTMLPreElement>(null);
	const atBottom = useRef<boolean>(true); // whether the log is scrolled to the bottom (then it follows new lines automatically)

	const logText = (s?.log ?? []).join('\n');
	useLayoutEffect(() => {
		const l = logRef.current;
		if (l && atBottom.current) l.scrollTop = l.scrollHeight;
	}, [logText, showLog]);

	if (!s) return null;
	const title = jobTitle(s, meta);
	const unit = isScrapePhase(s) ? 'job boards' : 'offers';
	const count = s.running && s.total ? `${s.done ?? 0}/${s.total} ${unit}` : '';
	const pct = s.total ? Math.round(((s.done ?? 0) / s.total) * 100) : 4;

	return (
		<section className='mx-auto max-w-6xl px-4 pb-3 sm:px-7' aria-live='polite' aria-label='Task progress'>
			<header className='flex flex-wrap items-baseline gap-3'>
				<h2 className='text-sm font-semibold'>{title}</h2>
				<output className='text-sm text-muted-foreground'>{count}</output>
				<Button variant='link' size='sm' className='h-auto p-0' onClick={() => setShowLog(v => !v)}>
					{showLog ? 'hide log' : 'show log'}
				</Button>
				{s.running && (
					<Button
						variant='link'
						size='sm'
						className='h-auto p-0 text-destructive'
						disabled={stop.isPending}
						onClick={() =>
							stop.mutate(undefined, { onSuccess: () => toast('Stopping after the current request…') })
						}>
						stop
					</Button>
				)}
			</header>
			<ProgressBar value={pct} className='mt-2 h-1.5' />
			{showLog && (
				<pre
					ref={logRef}
					className='mt-2.5 max-h-64 overflow-auto rounded-lg border bg-card p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap'
					onScroll={e => {
						const l = e.currentTarget;
						atBottom.current = l.scrollTop + l.clientHeight >= l.scrollHeight - 20;
					}}>
					{logText}
				</pre>
			)}
		</section>
	);
}
