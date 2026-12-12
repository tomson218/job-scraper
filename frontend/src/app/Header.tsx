import {
	BriefcaseBusiness,
	ChartColumn,
	FileText,
	ListChecks,
	RefreshCw,
	Settings,
	ShieldCheck,
	Sigma,
	Target,
} from 'lucide-react';
import { NavLink, useLocation } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { UserMenu } from '@/features/auth/components/UserMenu';
import { useStartAlive } from '@/features/jobs/api/mutations/useStartAlive';
import { useStartScrape } from '@/features/jobs/api/mutations/useStartScrape';
import { useJobStatus } from '@/features/jobs/api/queries/useJobStatus';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import { lastOffersPath } from '@/features/offers/filters/lastPath';
import { ago } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';
import { countOf } from '@/shared/common/countOf';
import type { Run, Stats } from '@/features/meta/types/stats';

const navClass = ({ isActive }: { isActive: boolean }) =>
	cn(
		'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground',
		isActive && 'bg-accent font-semibold text-foreground',
	);

const hasOffers = (stats: Stats) => stats.total > 0;
const hasVariants = (stats: Stats) => stats.variants > 0;
const hasExpired = (stats: Stats) => stats.dead > 0;

/** The line under the title: how many offers there are and when they were last fetched. */
function describeDatabase(isError: boolean, stats?: Stats, run?: Run): string {
	if (isError) return 'No connection to the server';
	if (!stats) return 'loading…';
	if (!hasOffers(stats)) return 'The database is empty – start by fetching offers';
	const variants = hasVariants(stats) ? ` (+${stats.variants} collapsed duplicates)` : '';
	const lastFetch = run ? ago(run.finished) : '—';
	const expired = hasExpired(stats) ? ` · ${stats.dead} probably expired` : '';
	return `${countOf(stats.total, 'offer')} in the database${variants} · last fetch ${lastFetch}${expired}`;
}

/** App header: name + stats, view menu, background jobs (scraping, liveness check). */
export function Header() {
	const { pathname } = useLocation();
	const { data: meta, isError } = useMeta();
	const running = !!useJobStatus().data?.running;
	const scrape = useStartScrape();
	const alive = useStartAlive();

	const st = meta?.stats;
	const run = meta?.runs?.[0];
	const subtitle = describeDatabase(isError, st, run);

	return (
		<header className='page-width flex flex-wrap items-center justify-between gap-4 pt-5 pb-3'>
			<hgroup className='flex items-center gap-3'>
				<span
					className='grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm'
					aria-hidden='true'>
					<BriefcaseBusiness className='size-5' />
				</span>
				<span>
					<h1 className='text-xl font-semibold tracking-tight'>Job offers</h1>
					<p className='text-subtle' aria-live='polite'>
						{subtitle}
					</p>
				</span>
			</hgroup>

			<nav aria-label='Views'>
				<ul className='flex gap-1'>
					{/* "Oferty" returns to the last list view (tab + filters + page) */}
					<li>
						<NavLink
							to={pathname.startsWith('/offers') ? pathname : lastOffersPath()}
							className={() => navClass({ isActive: pathname.startsWith('/offers') })}>
							<ListChecks className='size-4' /> Offers
						</NavLink>
					</li>
					<li>
						<NavLink to='/cv' className={navClass}>
							<FileText className='size-4' /> My CVs
						</NavLink>
					</li>
					<li>
						<NavLink to='/requirements' className={navClass}>
							<Target className='size-4' /> Requirements
						</NavLink>
					</li>
					<li>
						<NavLink to='/market' className={navClass}>
							<ChartColumn className='size-4' /> Market
						</NavLink>
					</li>
					<li>
						<NavLink to='/statistics' className={navClass}>
							<Sigma className='size-4' /> Statistics
						</NavLink>
					</li>
					<li>
						<NavLink to='/settings' className={navClass}>
							<Settings className='size-4' /> Settings
						</NavLink>
					</li>
				</ul>
			</nav>

			<menu className='flex flex-wrap gap-2' aria-label='Background tasks'>
				<li>
					<Button
						variant='outline'
						disabled={running || alive.isPending}
						title='Checks on the job boards whether saved offers are still listed (404 / redirect / "offer expired")'
						onClick={() =>
							alive.mutate(undefined, {
								onSuccess: r => {
									if (!r.started)
										toast.warning(
											r.running
												? 'A fetch is already running – the check will run after it'
												: 'Could not start',
										);
								},
								onError: e => toast.error(e.message),
							})
						}>
						<ShieldCheck /> Check if still online
					</Button>
				</li>
				<li>
					<Button
						disabled={running || scrape.isPending}
						onClick={() =>
							scrape.mutate(undefined, {
								onSuccess: r => {
									if (!r.started && !r.running) toast.error('Could not start');
								},
								onError: e => toast.error(e.message),
							})
						}>
						<RefreshCw className={running ? 'animate-spin' : ''} /> Fetch new offers
					</Button>
				</li>
				<UserMenu />
			</menu>
		</header>
	);
}
