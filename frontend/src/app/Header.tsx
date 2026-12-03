import {
	BriefcaseBusiness,
	ChartColumn,
	FileText,
	ListChecks,
	RefreshCw,
	Settings,
	ShieldCheck,
	Target,
} from 'lucide-react';
import { NavLink, useLocation } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { useStartAlive } from '@/features/jobs/api/mutations/useStartAlive';
import { useStartScrape } from '@/features/jobs/api/mutations/useStartScrape';
import { useJobStatus } from '@/features/jobs/api/queries/useJobStatus';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import { lastOffersPath } from '@/features/offers/filters/lastPath';
import { ago } from '@/shared/lib/format';
import { cn } from '@/shared/lib/utils';

const navClass = ({ isActive }: { isActive: boolean }) =>
	cn(
		'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground',
		isActive && 'bg-accent font-semibold text-foreground',
	);

/** App header: name + stats, view menu, background jobs (scraping, liveness check). */
export function Header() {
	const { pathname } = useLocation();
	const { data: meta, isError } = useMeta();
	const running = !!useJobStatus().data?.running;
	const scrape = useStartScrape();
	const alive = useStartAlive();

	const st = meta?.stats;
	const run = meta?.runs?.[0];
	const subtitle = isError
		? 'Brak połączenia z serwerem'
		: !st
			? 'ładowanie…'
			: st.total
				? `${st.total} ofert w bazie` +
					(st.variants ? ` (+${st.variants} zwiniętych duplikatów)` : '') +
					` · ostatnie pobranie ${run ? ago(run.finished) : '—'}` +
					(st.dead ? ` · ${st.dead} prawdopodobnie nieaktualnych` : '')
				: 'Baza jest pusta – zacznij od pobrania ofert';

	return (
		<header className='mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 pt-5 pb-3 sm:px-7'>
			<hgroup className='flex items-center gap-3'>
				<span
					className='grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm'
					aria-hidden='true'>
					<BriefcaseBusiness className='size-5' />
				</span>
				<span>
					<h1 className='text-xl font-semibold tracking-tight'>Oferty pracy</h1>
					<p className='text-sm text-muted-foreground' aria-live='polite'>
						{subtitle}
					</p>
				</span>
			</hgroup>

			<nav aria-label='Widoki'>
				<ul className='flex gap-1'>
					{/* "Oferty" returns to the last list view (tab + filters + page) */}
					<li>
						<NavLink
							to={pathname.startsWith('/offers') ? pathname : lastOffersPath()}
							className={() => navClass({ isActive: pathname.startsWith('/offers') })}>
							<ListChecks className='size-4' /> Oferty
						</NavLink>
					</li>
					<li>
						<NavLink to='/cv' className={navClass}>
							<FileText className='size-4' /> Moje CV
						</NavLink>
					</li>
					<li>
						<NavLink to='/requirements' className={navClass}>
							<Target className='size-4' /> Wymagania
						</NavLink>
					</li>
					<li>
						<NavLink to='/market' className={navClass}>
							<ChartColumn className='size-4' /> Rynek
						</NavLink>
					</li>
					<li>
						<NavLink to='/settings' className={navClass}>
							<Settings className='size-4' /> Ustawienia
						</NavLink>
					</li>
				</ul>
			</nav>

			<menu className='flex flex-wrap gap-2' aria-label='Zadania w tle'>
				<li>
					<Button
						variant='outline'
						disabled={running || alive.isPending}
						title='Sprawdza na portalach, czy zapisane oferty wciąż wiszą (404 / przekierowanie / „oferta wygasła”)'
						onClick={() =>
							alive.mutate(undefined, {
								onSuccess: r => {
									if (!r.started)
										toast.warning(
											r.running
												? 'Trwa już pobieranie – aktualność sprawdzi się po nim'
												: 'Nie udało się uruchomić',
										);
								},
								onError: e => toast.error(e.message),
							})
						}>
						<ShieldCheck /> Sprawdź aktualność
					</Button>
				</li>
				<li>
					<Button
						disabled={running || scrape.isPending}
						onClick={() =>
							scrape.mutate(undefined, {
								onSuccess: r => {
									if (!r.started && !r.running) toast.error('Nie udało się uruchomić');
								},
								onError: e => toast.error(e.message),
							})
						}>
						<RefreshCw className={running ? 'animate-spin' : ''} /> Pobierz nowe oferty
					</Button>
				</li>
			</menu>
		</header>
	);
}
