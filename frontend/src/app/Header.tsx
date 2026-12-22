import { useId, useState, type KeyboardEvent } from 'react';
import { BriefcaseBusiness, Menu, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { LanguageToggle } from '@/app/LanguageToggle';
import { MainNav } from '@/app/MainNav';
import { UserMenu } from '@/features/auth/components/UserMenu';
import { useIsAdmin } from '@/features/auth/hooks/useIsAdmin';
import { useStartAlive } from '@/features/jobs/api/mutations/useStartAlive';
import { useStartScrape } from '@/features/jobs/api/mutations/useStartScrape';
import { useJobStatus } from '@/features/jobs/api/queries/useJobStatus';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import { ago } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';
import type { Run, Stats } from '@/features/meta/types/stats';
import { t } from '@/shared/translations/translate';

const hasOffers = (stats: Stats) => stats.total > 0;
const hasVariants = (stats: Stats) => stats.variants > 0;
const hasExpired = (stats: Stats) => stats.dead > 0;

/** The line under the title: how many offers there are and when they were last fetched. */
function describeDatabase(isError: boolean, stats?: Stats, run?: Run): string {
	if (isError) return t('No connection to the server');
	if (!stats) return t('loading…');
	if (!hasOffers(stats)) return t('The database is empty. Start by fetching offers');
	const fetched = run ? ` · ${t('fetched {when}', { when: ago(run.finished) })}` : '';
	const expired = hasExpired(stats) ? t(' · {count} probably expired', { count: stats.dead }) : '';
	const total = t('{count} offer in the database|{count} offers in the database', { count: stats.total });
	return `${total}${fetched}${expired}`;
}

/** The tooltip of that line: the same offer listed on several boards counts once. */
const describeDuplicates = (stats?: Stats) =>
	stats && hasVariants(stats)
		? t('+{count} duplicates on other boards, shown as one card', { count: stats.variants })
		: undefined;

/** Below the `lg` breakpoint the view menu and the header buttons hide behind a hamburger button. */
const collapsedClass = (open: boolean) =>
	cn(open ? 'flex basis-full border-t pt-3' : 'hidden', 'lg:flex lg:basis-auto lg:border-0 lg:pt-0');

const isEscape = (e: KeyboardEvent) => e.key === 'Escape';

/**
 * App header: name + stats, view menu, background jobs (scraping, liveness check – admins only, they change the offers
 * every account shares); a hamburger menu on small screens.
 */
export function Header() {
	const [menuOpen, setMenuOpen] = useState(false);
	const menuId = useId();
	const navId = `${menuId}-views`;
	const tasksId = `${menuId}-tasks`;
	const menuIds = `${navId} ${tasksId}`;
	const { data: meta, isError } = useMeta();
	const running = !!useJobStatus().data?.running;
	const scrape = useStartScrape();
	const alive = useStartAlive();
	const admin = useIsAdmin();

	const st = meta?.stats;
	const run = meta?.runs?.[0];
	const subtitle = describeDatabase(isError, st, run);
	const collapsed = collapsedClass(menuOpen);
	const MenuIcon = menuOpen ? X : Menu;
	const menuLabel = menuOpen ? t('Close menu') : t('Open menu');
	const closeMenu = () => setMenuOpen(false);
	const toggleMenu = () => setMenuOpen(open => !open);
	const closeOnEscape = (e: KeyboardEvent) => {
		if (isEscape(e)) closeMenu();
	};

	return (
		<header className='page-width pt-5 pb-1' onKeyDown={closeOnEscape}>
			<div className='flex items-center justify-between gap-4'>
				<hgroup className='flex min-w-0 items-center gap-3'>
					<span
						className='grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm'
						aria-hidden='true'>
						<BriefcaseBusiness className='size-5' />
					</span>
					<span className='min-w-0'>
						<h1 className='text-xl font-semibold tracking-tight'>{t('Job offers')}</h1>
						<p className='text-subtle truncate' aria-live='polite' title={describeDuplicates(st)}>
							{subtitle}
						</p>
					</span>
				</hgroup>

				<menu className='flex shrink-0 items-center gap-1' aria-label={t('Account')}>
					<LanguageToggle />
					<UserMenu />
					<li className='lg:hidden'>
						<Button
							variant='ghost'
							size='icon'
							aria-label={menuLabel}
							aria-expanded={menuOpen}
							aria-controls={menuIds}
							onClick={toggleMenu}>
							<MenuIcon />
						</Button>
					</li>
				</menu>
			</div>

			<div className={cn('mt-4 flex flex-wrap items-center gap-3 border-b pb-3', !menuOpen && 'max-lg:hidden')}>
				<MainNav id={navId} className={collapsed} onNavigate={closeMenu} />

				<menu
					id={tasksId}
					className={cn('flex-wrap gap-2 lg:ml-auto', collapsed)}
					aria-label={t('Background tasks')}>
					{admin && (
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
														? t('A fetch is already running. The check starts when it ends')
														: t('Could not start'),
												);
										},
										onError: e => toast.error(e.message),
									})
								}>
								<ShieldCheck /> {t('Check if still online')}
							</Button>
						</li>
					)}
					{admin && (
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
					)}
					<UserMenu inMenu />
				</menu>
			</div>
		</header>
	);
}
