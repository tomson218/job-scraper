import { useEffect } from 'react';
import { CheckCheck, Download } from 'lucide-react';
import { Navigate, useLocation, useParams } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { exportCsvUrl, exportXlsxUrl } from '@/features/offers/api/links';
import { useMarkSeen } from '@/features/offers/api/mutations/useMarkSeen';
import { CheckExpiredButton } from '@/features/offers/components/CheckExpiredButton';
import { CheckShownButton } from '@/features/offers/components/CheckShownButton';
import { OfferFilters } from '@/features/offers/components/OfferFilters';
import { OfferList } from '@/features/offers/components/OfferList';
import { OfferTabs } from '@/features/offers/components/OfferTabs';
import { CategoryBar } from '@/features/offers/components/CategoryBar';
import { SavedViews } from '@/features/offers/components/SavedViews';
import { SectionBar } from '@/features/sections/components/SectionBar';
import { RulesButton } from '@/features/rules/components/RulesButton';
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
	const seen = useMarkSeen();

	useEffect(() => rememberOffersPath(location.pathname + location.search), [location.pathname, location.search]);

	return (
		<main className='mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-1 px-4 pb-24 sm:px-7'>
			<h2 className='sr-only'>{t('Offers')}</h2>
			<header className='flex flex-wrap items-end justify-between gap-2'>
				<OfferTabs filters={filters} />
				<menu className='cluster w-full min-w-0 pb-1.5 md:w-auto' aria-label={t('List actions')}>
					<RulesButton />
					<li>
						<CheckShownButton filters={filters} />
					</li>
					<li>
						<CheckExpiredButton />
					</li>
					<li>
						<Button
							variant='outline'
							size='sm'
							disabled={seen.isPending}
							title={t('Everything you see now stops being marked as new')}
							onClick={() =>
								seen.mutate(undefined, {
									onSuccess: () => toast.success(t('Everything marked as seen')),
								})
							}>
							<CheckCheck /> {t('Mark all as seen')}
						</Button>
					</li>
					<li>
						<Button variant='outline' size='sm' asChild>
							<a
								href={exportXlsxUrl(filters)}
								title={t('Download the filtered list (all pages) as .xlsx')}>
								<Download /> Excel
							</a>
						</Button>
					</li>
					<li>
						<Button variant='outline' size='sm' asChild>
							<a href={exportCsvUrl(filters)} title={t('Download the filtered list (all pages) as .csv')}>
								<Download /> CSV
							</a>
						</Button>
					</li>
				</menu>
			</header>
			<SavedViews filters={filters} />
			<CategoryBar filters={filters} update={update} />
			<SectionBar filters={filters} update={update} />
			<OfferFilters filters={filters} update={update} clear={clear} />
			<p className='text-hint hidden md:block'>
				{t('Shortcuts:')} <kbd>j</kbd>/<kbd>k</kbd> {t('next/previous')} · <kbd>s</kbd> {t('star')} ·{' '}
				<kbd>i</kbd> {t('interesting')} · <kbd>r</kbd> {t('reject')} · <kbd>h</kbd> {t('hide')} · <kbd>a</kbd>{' '}
				{t('applied')} · <kbd>o</kbd> {t('open')} · <kbd>x</kbd> {t('select')}
			</p>
			<OfferList filters={filters} paging={paging} setPaging={setPaging} />
		</main>
	);
}
