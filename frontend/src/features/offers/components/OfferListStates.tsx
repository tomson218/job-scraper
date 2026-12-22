import { RotateCw, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { EmptyState } from '@/features/offers/components/EmptyState';
import { countActiveFilters } from '@/features/offers/filters/model';
import type { Filters } from '@/features/offers/types/filters';
import { t } from '@/shared/translations/translate';

/** How many placeholder cards show while the first page loads. */
const PLACEHOLDERS = 4;
/** Tabs that empty out as the user works through them – an empty one is the goal, not a problem. */
const WORK_TABS: Filters['status'][] = ['fresh', 'active'];

/** The search, the panel filters or the job categories narrow the list. */
const isNarrowed = (f: Filters) => !!f.q || f.categories.length > 0 || countActiveFilters(f) > 0;

/** Placeholder cards in the shape of an offer while the first page loads, so the page does not jump. */
export function OfferListLoading() {
	return (
		<ol className='stack-sm' aria-label={t('Loading offers')}>
			{Array.from({ length: PLACEHOLDERS }, (_, i) => (
				<li key={i} className='grid animate-pulse gap-2.5 rounded-xl border bg-card px-4 py-4 pl-11'>
					<span className='h-4 w-2/5 rounded bg-muted' />
					<span className='h-3 w-1/4 rounded bg-muted' />
					<span className='h-3 w-3/5 rounded bg-muted' />
					<span className='mt-2 h-7 w-full rounded bg-muted/60' />
				</li>
			))}
		</ol>
	);
}

/** Loading failed: what happened, the server's words and a way to try again. */
export function OfferListError({ message, onRetry }: { message: string; onRetry: () => void }) {
	return (
		<EmptyState
			title={t('Could not load the offers')}
			action={
				<Button variant='outline' size='sm' onClick={onRetry}>
					<RotateCw /> {t('Try again')}
				</Button>
			}>
			{t('Check that the app is running, then try again.')} <small className='block'>{message}</small>
		</EmptyState>
	);
}

interface EmptyProps {
	filters: Filters;
	hasAnyOffers: boolean;
	onClearFilters: () => void;
}

/** Nothing to show: no offers at all, nothing matching the filters, or a work tab that has been cleared. */
export function OfferListEmpty({ filters, hasAnyOffers, onClearFilters }: EmptyProps) {
	if (!hasAnyOffers)
		return (
			<EmptyState title={t('No offers yet')}>
				{t('Click')} <b>{t('Fetch new offers')}</b> {t('to collect offers from all job boards.')}
			</EmptyState>
		);
	if (isNarrowed(filters))
		return (
			<EmptyState
				title={t('No offers match')}
				action={
					<Button variant='outline' size='sm' onClick={onClearFilters}>
						<X /> {t('Clear filters')}
					</Button>
				}>
				{t('Nothing in this tab matches the filters.')}
			</EmptyState>
		);
	if (WORK_TABS.includes(filters.status))
		return <EmptyState title={t('All caught up')}>{t('New offers show up here after the next fetch.')}</EmptyState>;
	return <EmptyState title={t('Nothing here yet')}>{t('Offers you move to this tab show up here.')}</EmptyState>;
}
