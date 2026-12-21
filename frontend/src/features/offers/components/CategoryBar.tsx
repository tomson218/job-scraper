import { Briefcase, Loader2, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { CategoryPicker } from '@/shared/components/CategoryPicker';
import { RemovableChips } from '@/shared/components/RemovableChips';
import { categoryLabel, categoryLabels } from '@/shared/common/categories';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import { useRejectMatching } from '@/features/offers/hooks/useRejectMatching';
import type { Filters } from '@/features/offers/types/filters';
import type { FiltersUpdate } from '@/features/offers/types/ui';
import { t } from '@/shared/translations/translate';

/** Tabs where rejecting makes no sense – the offers are already out of the way. */
const CLOSED_TABS: Filters['status'][] = ['rejected', 'hidden'];

/**
 * Job categories above the list, e.g. "Backend › Python", "Warehouse & Logistics": a dropdown with checkboxes, the
 * chosen ones as removable chips and "Reject all in these categories".
 */
export function CategoryBar({ filters: f, update }: { filters: Filters; update: FiltersUpdate }) {
	const { data: meta } = useMeta();
	const tree = meta?.categories ?? [];
	const chosen = f.categories;
	const { reject, isPending } = useRejectMatching(count =>
		t('Reject {count} offer from: {categories}?|Reject {count} offers from: {categories}?', {
			count,
			categories: categoryLabels(tree, chosen),
		}),
	);
	if (!tree.length) return null;
	const setChosen = (categories: string[]) => update({ categories });
	const canReject = chosen.length > 0 && !CLOSED_TABS.includes(f.status);

	return (
		<nav aria-label={t('Job categories')} className='flex flex-wrap items-center gap-1.5 pt-3'>
			<Briefcase className='size-4 shrink-0 text-muted-foreground' aria-hidden='true' />
			<span className='mr-1 shrink-0 text-sm font-semibold'>{t('Categories')}</span>
			<CategoryPicker tree={tree} chosen={chosen} onChange={setChosen} />
			{chosen.length > 0 && (
				<RemovableChips
					items={chosen.map(key => ({ key, label: categoryLabel(tree, key) }))}
					label={t('Chosen categories')}
					onRemove={key => setChosen(chosen.filter(k => k !== key))}
				/>
			)}
			{canReject && (
				<Button
					variant='ghost'
					size='sm'
					className='h-7 text-destructive hover:text-destructive'
					disabled={isPending}
					onClick={() => reject(f)}
					title={t('Moves all offers of the chosen categories (after the current filters) to rejected')}>
					{isPending ? <Loader2 className='animate-spin' /> : <X />} {t('Reject all in these categories')}
				</Button>
			)}
		</nav>
	);
}
