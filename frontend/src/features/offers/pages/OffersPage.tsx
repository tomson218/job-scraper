import { useEffect } from 'react';
import { Navigate, useLocation, useParams } from 'react-router';
import { ListActions } from '@/features/offers/components/ListActions';
import { OfferFilters } from '@/features/offers/components/OfferFilters';
import { ListShortcuts } from '@/features/offers/components/ListShortcuts';
import { OfferList } from '@/features/offers/components/OfferList';
import { OfferTabs } from '@/features/offers/components/OfferTabs';
import { rememberOffersPath } from '@/features/offers/filters/lastPath';
import { isTab } from '@/features/offers/filters/url';
import { useFilters } from '@/features/offers/filters/useFilters';
import { t } from '@/shared/translations/translate';

/** The /offers/:tab view – the tab in the path, filters and page in the URL parameters (they survive a reload). */
export function OffersPage() {
	const { tab } = useParams();
	if (!isTab(tab)) return <Navigate to='/offers/active' replace />;
	return <OffersView />;
}

function OffersView() {
	const location = useLocation();
	const { filters, paging, update, clear, setPaging } = useFilters();

	useEffect(() => rememberOffersPath(location.pathname + location.search), [location.pathname, location.search]);

	return (
		<main className='mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-1 px-4 pb-24 sm:px-7'>
			<h2 className='sr-only'>{t('Offers')}</h2>
			<header className='flex flex-wrap items-end justify-between gap-2'>
				<OfferTabs filters={filters} />
				<ListActions filters={filters} />
			</header>
			<ListShortcuts filters={filters} update={update} />
			<OfferFilters filters={filters} update={update} clear={clear} />
			<p className='text-hint hidden md:block'>
				{t('Shortcuts:')} <kbd>j</kbd>/<kbd>k</kbd> {t('next/previous')} · <kbd>s</kbd> {t('star')} ·{' '}
				<kbd>i</kbd> {t('interesting')} · <kbd>r</kbd> {t('reject')} · <kbd>h</kbd> {t('hide')} · <kbd>a</kbd>{' '}
				{t('applied')} · <kbd>o</kbd> {t('open')} · <kbd>x</kbd> {t('select')}
			</p>
			<OfferList filters={filters} paging={paging} setPaging={setPaging} onClearFilters={clear} />
		</main>
	);
}
