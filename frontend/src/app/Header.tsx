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
import { LanguageToggle } from '@/app/LanguageToggle';
import { UserMenu } from '@/features/auth/components/UserMenu';
import { useStartAlive } from '@/features/jobs/api/mutations/useStartAlive';
import { useStartScrape } from '@/features/jobs/api/mutations/useStartScrape';
import { useJobStatus } from '@/features/jobs/api/queries/useJobStatus';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import { lastOffersPath } from '@/features/offers/filters/lastPath';
import { ago } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';
import type { Run, Stats } from '@/features/meta/types/stats';
import { t } from '@/shared/i18n/translate';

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
	if (isError) return t('No connection to the server');
	if (!stats) return t('loading…');
	if (!hasOffers(stats)) return t('The database is empty – start by fetching offers');
	const variants = hasVariants(stats) ? t(' (+{count} collapsed duplicates)', { count: stats.variants }) : '';
	const lastFetch = run ? ago(run.finished) : '—';
	const expired = hasExpired(stats) ? t(' · {count} probably expired', { count: stats.dead }) : '';
	const total = t('{count} offer in the database|{count} offers in the database', { count: stats.total });
	return `${total}${variants} · ${t('last fetch {when}', { when: lastFetch })}${expired}`;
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
					<h1 className='text-xl font-semibold tracking-tight'>{t('Job offers')}</h1>
					<p className='text-subtle' aria-live='polite'>
						{subtitle}
					</p>
				</span>
			</hgroup>

			<nav aria-label={t('Views')}>
				<ul className='flex gap-1'>
					{/* "Oferty" returns to the last list view (tab + filters + page) */}
					<li>
						<NavLink
							to={pathname.startsWith('/offers') ? pathname : lastOffersPath()}
							className={() => navClass({ isActive: pathname.startsWith('/offers') })}>
							<ListChecks className='size-4' /> {t('Offers')}
						</NavLink>
					</li>
					<li>
						<NavLink to='/cv' className={navClass}>
							<FileText className='size-4' /> {t('My CVs')}
						</NavLink>
					</li>
					<li>
						<NavLink to='/requirements' className={navClass}>
							<Target className='size-4' /> {t('Requirements')}
						</NavLink>
					</li>
					<li>
						<NavLink to='/market' className={navClass}>
							<ChartColumn className='size-4' /> {t('Market')}
						</NavLink>
					</li>
					<li>
						<NavLink to='/statistics' className={navClass}>
							<Sigma className='size-4' /> {t('Statistics')}
						</NavLink>
					</li>
					<li>
						<NavLink to='/settings' className={navClass}>
							<Settings className='size-4' /> {t('Settings')}
						</NavLink>
					</li>
				</ul>
			</nav>

			<menu className='flex flex-wrap gap-2' aria-label={t('Background tasks')}>
				<li>
					<Button
						variant='outline'
						disabled={running || alive.isPending}
						title={t(
							'Checks on the job boards whether saved offers are still listed (404 / redirect / "offer expired")',
						)}
						onClick={() =>
							alive.mutate(undefined, {
								onSuccess: r => {
									if (!r.started)
										toast.warning(
											r.running
												? t('A fetch is already running – the check will run after it')
												: t('Could not start'),
										);
								},
								onError: e => toast.error(e.message),
							})
						}>
						<ShieldCheck /> {t('Check if still online')}
					</Button>
				</li>
				<li>
					<Button
						disabled={running || scrape.isPending}
						onClick={() =>
							scrape.mutate(undefined, {
								onSuccess: r => {
									if (!r.started && !r.running) toast.error(t('Could not start'));
								},
								onError: e => toast.error(e.message),
							})
						}>
						<RefreshCw className={running ? 'animate-spin' : ''} /> {t('Fetch new offers')}
					</Button>
				</li>
				<LanguageToggle />
				<UserMenu />
			</menu>
		</header>
	);
}
