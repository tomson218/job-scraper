import { useLayoutEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { Progress as ProgressBar } from '@/shared/components/ui/progress';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import type { Meta } from '@/features/meta/types/meta';
import { useStopJob } from '@/features/jobs/api/mutations/useStopJob';
import { useIsAdmin } from '@/features/auth/hooks/useIsAdmin';
import { useJobStatus } from '@/features/jobs/api/queries/useJobStatus';
import type { JobStatus } from '@/features/jobs/types/jobStatus';
import type { TextKey } from '@/shared/translations/dictionary';
import { t } from '@/shared/translations/translate';

function summary(s: JobStatus, meta?: Meta): string {
	const names = Object.fromEntries((meta?.sources ?? []).map(x => [x.key, x.name]));
	const stats = Object.entries(s.stats ?? {});
	const nw = stats.reduce((a, [, x]) => a + (x.new ?? 0), 0);
	const errs = stats.filter(([, x]) => x.error).map(([k]) => names[k] ?? k);
	const al = s.alive ?? {};
	const parts: string[] = [];
	if (stats.length) parts.push(t('{count} new offer|{count} new offers', { count: nw }));
	if (al.checked) parts.push(t('checked {checked}, expired {dead}', { checked: al.checked, dead: al.dead ?? 0 }));
	if (s.travel?.checked)
		parts.push(
			t('commute computed for {count} offer|commute computed for {count} offers', { count: s.travel.checked }),
		);
	if (errs.length) parts.push(t('problems: {names}', { names: errs.join(', ') }));
	return t('Done') + (parts.length ? ' – ' + parts.join(' · ') : '');
}

const PHASE_TITLES: Partial<Record<NonNullable<JobStatus['phase']>, TextKey>> = {
	alive: 'Checking whether offers are still online…',
	travel: 'Computing distance and driving time…',
};
const isScrapePhase = (s: JobStatus) => !s.phase || s.phase === 'scrape';

/** Bar title: the phase of the running job or the summary of a finished one. */
function jobTitle(s: JobStatus, meta?: Meta): string {
	if (!s.running) return summary(s, meta);
	const phaseTitle = PHASE_TITLES[s.phase || 'scrape'];
	if (phaseTitle) return t(phaseTitle);
	return s.current ? t('Fetching: {name}', { name: s.current }) : t('Starting…');
}

/** Progress bar of scraping / liveness check + log. */
export function JobProgress() {
	const { data: s } = useJobStatus();
	const { data: meta } = useMeta();
	const stop = useStopJob();
	const admin = useIsAdmin();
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
	/** only an admin started the job, so only an admin stops it */
	const canStop = admin && !!s.running;
	const progress = { done: s.done ?? 0, total: s.total ?? 0 };
	const counted = isScrapePhase(s) ? t('{done}/{total} job boards', progress) : t('{done}/{total} offers', progress);
	const count = s.running && s.total ? counted : '';
	const pct = s.total ? Math.round(((s.done ?? 0) / s.total) * 100) : 4;

	return (
		<section className='page-width pb-3' aria-live='polite' aria-label={t('Task progress')}>
			<header className='flex flex-wrap items-baseline gap-3'>
				<h2 className='text-sm font-semibold'>{title}</h2>
				<output className='text-subtle'>{count}</output>
				<Button variant='link' size='sm' className='h-auto p-0' onClick={() => setShowLog(v => !v)}>
					{showLog ? t('hide log') : t('show log')}
				</Button>
				{canStop && (
					<Button
						variant='link'
						size='sm'
						className='h-auto p-0 text-destructive'
						disabled={stop.isPending}
						onClick={() =>
							stop.mutate(undefined, { onSuccess: () => toast(t('Stopping after the current request…')) })
						}>
						{t('stop')}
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
