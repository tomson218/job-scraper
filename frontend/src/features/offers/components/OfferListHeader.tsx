import { ListChecks, Loader2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Label } from '@/shared/components/ui/label';
import type { Paging } from '@/features/offers/types/filters';
import type { Offer } from '@/features/offers/types/offer';
import type { OffersPage } from '@/features/offers/types/requests';
import type { OfferSelection } from '@/features/offers/types/ui';
import { t } from '@/shared/translations/translate';

interface Props {
	offers: Offer[];
	total: OffersPage['total'];
	page: Paging['page'];
	pages: Paging['page'];
	isFetching: boolean;
	selected: OfferSelection;
	setSelected: (uids: OfferSelection) => void;
	allMatching: boolean;
	setAllMatching: (on: boolean) => void;
	loadingAll: boolean;
	selectAllMatching: () => void;
}

/** State of the "select all on this page" checkbox. */
function checkboxState(isAllSelected: boolean, selectedCount: number): boolean | 'indeterminate' {
	if (isAllSelected) return true;
	if (selectedCount > 0) return 'indeterminate';
	return false;
}

function countText(total: number, page: number, pages: number): string {
	if (!total) return '';
	const pageText = pages > 1 ? t(' · page {page} of {pages}', { page: Math.min(page, pages), pages }) : '';
	return t('{count} offer|{count} offers', { count: total }) + pageText;
}

/** Above the list: select the page, how many offers match, and "select all matching" (from every page). */
export function OfferListHeader({
	offers,
	total,
	page,
	pages,
	isFetching,
	selected,
	setSelected,
	allMatching,
	setAllMatching,
	loadingAll,
	selectAllMatching,
}: Props) {
	const loadedSelected = offers.filter(o => selected.has(o.uid)).length;
	const allLoadedSelected = offers.length > 0 && loadedSelected === offers.length;
	// only when the filters match more offers than this page holds – otherwise the page checkbox does the same
	const canSelectAllMatching = total > offers.length && !allMatching;

	return (
		<header className='flex flex-wrap items-center justify-between gap-2 px-0.5 py-2.5 text-sm'>
			<h2 id='offers-heading' className='sr-only'>
				{t('Offers')}
			</h2>
			<Label className='font-normal leading-normal flex items-center gap-2'>
				<Checkbox
					aria-label={t('Select all on this page')}
					checked={checkboxState(allLoadedSelected, loadedSelected)}
					onCheckedChange={v => {
						setAllMatching(false);
						setSelected(v === true ? new Set(offers.map(o => o.uid)) : new Set());
					}}
				/>
				<output className='text-muted-foreground'>{countText(total, page, pages)}</output>
				{isFetching && (
					<Loader2 className='size-3.5 animate-spin text-muted-foreground' aria-label={t('refreshing')} />
				)}
			</Label>
			{canSelectAllMatching && (
				<Button
					variant='link'
					size='sm'
					className='h-auto px-1'
					disabled={loadingAll}
					onClick={selectAllMatching}>
					{loadingAll ? <Loader2 className='animate-spin' /> : <ListChecks />}{' '}
					{t('Select all matching the filters ({total})', { total })}
				</Button>
			)}
		</header>
	);
}
