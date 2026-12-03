import { useEffect } from 'react';
import { CheckCheck, Download } from 'lucide-react';
import { Navigate, useLocation, useParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { exportXlsxUrl } from '@/features/offers/api/links';
import { useMarkSeen } from '@/features/offers/api/mutations/useMarkSeen';
import { OfferFilters } from '@/features/offers/components/OfferFilters';
import { OfferList } from '@/features/offers/components/OfferList';
import { OfferTabs } from '@/features/offers/components/OfferTabs';
import { GroupBar } from '@/features/offers/components/GroupBar';
import { RulesButton } from '@/features/rules/components/RulesButton';
import { rememberOffersPath } from '@/features/offers/filters/lastPath';
import { isTab } from '@/features/offers/filters/url';
import { useFilters } from '@/features/offers/filters/useFilters';

/** The /offers/:tab view – the tab in the path, filters and page in the URL parameters (they survive a reload). */
export function OffersPage() {
	const { tab } = useParams();
	if (!isTab(tab)) return <Navigate to='/offers/active' replace />;
	return <OffersView />;
}

function OffersView() {
	const location = useLocation();
	const { filters, paging, update, clear, setPaging } = useFilters();
	const seen = useMarkSeen();

	useEffect(() => rememberOffersPath(location.pathname + location.search), [location.pathname, location.search]);

	return (
		<main className='mx-auto grid max-w-6xl gap-1 px-4 pb-24 sm:px-7'>
			<h2 className='sr-only'>Oferty</h2>
			<header className='flex flex-wrap items-end justify-between gap-2'>
				<OfferTabs filters={filters} />
				<menu className='flex gap-2 pb-1.5' aria-label='Akcje listy'>
					<RulesButton />
					<li>
						<Button
							variant='outline'
							size='sm'
							disabled={seen.isPending}
							title='Wszystko, co teraz widzisz, przestanie być oznaczone jako nowe'
							onClick={() =>
								seen.mutate(undefined, {
									onSuccess: () => toast.success('Wszystko oznaczone jako przejrzane'),
								})
							}>
							<CheckCheck /> Oznacz jako przejrzane
						</Button>
					</li>
					<li>
						<Button variant='outline' size='sm' asChild>
							<a
								href={exportXlsxUrl(filters)}
								title='Pobierz przefiltrowaną listę (wszystkie strony) jako .xlsx'>
								<Download /> Excel
							</a>
						</Button>
					</li>
				</menu>
			</header>
			<GroupBar filters={filters} update={update} />
			<OfferFilters filters={filters} update={update} clear={clear} />
			<p className='text-xs text-muted-foreground'>
				Skróty: <kbd>j</kbd>/<kbd>k</kbd> następna/poprzednia · <kbd>s</kbd> ulubiona · <kbd>i</kbd> ciekawa ·{' '}
				<kbd>r</kbd> odrzuć · <kbd>h</kbd> ukryj · <kbd>a</kbd> aplikowałem · <kbd>o</kbd> otwórz · <kbd>x</kbd>{' '}
				zaznacz
			</p>
			<OfferList filters={filters} paging={paging} setPaging={setPaging} />
		</main>
	);
}
