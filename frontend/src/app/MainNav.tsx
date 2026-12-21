import { ChartColumn, FileText, ListChecks, Settings, Sigma, Target, type LucideIcon } from 'lucide-react';
import { NavLink, useLocation } from 'react-router';
import { lastOffersPath } from '@/features/offers/filters/lastPath';
import { cn } from '@/shared/lib/utils';
import type { TextKey } from '@/shared/translations/dictionary';
import { t } from '@/shared/translations/translate';

const navClass = ({ isActive }: { isActive: boolean }) =>
	cn(
		'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground',
		isActive && 'bg-accent font-semibold text-foreground',
	);

type View = { to: string; label: TextKey; Icon: LucideIcon };

const VIEWS: View[] = [
	{ to: '/cv', label: 'My CVs', Icon: FileText },
	{ to: '/requirements', label: 'Requirements', Icon: Target },
	{ to: '/market', label: 'Market', Icon: ChartColumn },
	{ to: '/statistics', label: 'Statistics', Icon: Sigma },
	{ to: '/settings', label: 'Settings', Icon: Settings },
];

/** The view menu. `onNavigate` runs after a link is clicked (the mobile menu closes itself). */
export function MainNav({ id, className, onNavigate }: { id?: string; className?: string; onNavigate?: () => void }) {
	const { pathname } = useLocation();
	const isOffers = pathname.startsWith('/offers');
	// "Offers" returns to the last list view (tab + filters + page)
	const offersPath = isOffers ? pathname : lastOffersPath();

	return (
		<nav id={id} aria-label={t('Views')} className={className}>
			<ul className='flex flex-col gap-1 lg:flex-row'>
				<li>
					<NavLink to={offersPath} className={() => navClass({ isActive: isOffers })} onClick={onNavigate}>
						<ListChecks className='size-4' /> {t('Offers')}
					</NavLink>
				</li>
				{VIEWS.map(({ to, label, Icon }) => (
					<li key={to}>
						<NavLink to={to} className={navClass} onClick={onNavigate}>
							<Icon className='size-4' /> {t(label)}
						</NavLink>
					</li>
				))}
			</ul>
		</nav>
	);
}
