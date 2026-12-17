import type { ReactNode } from 'react';
import { Briefcase, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { ChipRow } from '@/shared/components/ChipRow';
import { Toggle } from '@/shared/components/ui/toggle';
import { useConfirm } from '@/shared/components/Confirm';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import { useBulkUpdate } from '@/features/offers/api/mutations/useBulkUpdate';
import { useFetchMatchingUids } from '@/features/offers/api/queries/useMatchingUids';
import type { Filters } from '@/features/offers/types/filters';
import type { FiltersUpdate } from '@/features/offers/types/ui';
import { t } from '@/shared/i18n/translate';

/**
 * Job group tabs (Settings → Job title groups), e.g. "Magazyn", "Data / BI".
 * The selected group filters the list; "Reject the whole group" moves the matching offers to rejected.
 */
export function GroupBar({ filters: f, update }: { filters: Filters; update: FiltersUpdate }) {
	const { data: meta } = useMeta();
	const confirm = useConfirm();
	const bulk = useBulkUpdate();
	const fetchUids = useFetchMatchingUids();
	const groups = meta?.title_groups ?? [];
	if (!groups.length) return null;
	const canRejectGroup = !!f.group && !['rejected', 'hidden'].includes(f.status);

	const rejectGroup = async () => {
		try {
			const { uids, total } = await fetchUids(f);
			if (!total) return void toast(t('Nothing to reject'));
			if (
				!(await confirm(
					t(
						'Reject {count} offer from the group "{group}"?|Reject {count} offers from the group "{group}"?',
						{ count: total, group: f.group },
					),
					t('Applies to all offers matching the current filters and tab, also on other pages.'),
				))
			)
				return;
			bulk.mutate(
				{ uids, status: 'rejected' },
				{
					onSuccess: r =>
						toast.success(t('Rejected {count} offer|Rejected {count} offers', { count: r.updated })),
					onError: e => toast.error(e.message),
				},
			);
		} catch (e) {
			toast.error(t('Could not load the offer list: {message}', { message: (e as Error).message }));
		}
	};

	return (
		<nav aria-label={t('Job title groups')} className='flex flex-wrap items-start gap-1.5 pt-3 md:flex-nowrap'>
			<Briefcase className='mt-1.5 size-4 shrink-0 text-muted-foreground' aria-hidden='true' />
			<span className='mr-1 shrink-0 text-sm leading-7 font-semibold'>{t('Job titles')}</span>
			<ChipRow className='basis-full md:flex-1 md:basis-auto' rowClassName='md:gap-1.5'>
				<GroupChip on={!f.group} onClick={() => update({ group: '' })}>
					{t('all')}
				</GroupChip>
				{groups.map(g => (
					<GroupChip
						key={g.name}
						on={f.group.toLowerCase() === g.name.toLowerCase()}
						title={t('Title contains: {patterns}', { patterns: g.patterns.join(', ') })}
						onClick={() => update({ group: f.group.toLowerCase() === g.name.toLowerCase() ? '' : g.name })}>
						{g.name}
						<span className='font-normal text-muted-foreground'>{g.count}</span>
					</GroupChip>
				))}
				{canRejectGroup && (
					<Button
						variant='ghost'
						size='sm'
						className='h-7 text-destructive hover:text-destructive'
						disabled={bulk.isPending}
						onClick={rejectGroup}
						title={t('Moves all offers of this group (after the current filters) to rejected')}>
						{bulk.isPending ? <Loader2 className='animate-spin' /> : <X />} {t('Reject the whole group')}
					</Button>
				)}
			</ChipRow>
		</nav>
	);
}

function GroupChip({
	on,
	onClick,
	title,
	children,
}: {
	on: boolean;
	onClick: () => void;
	title?: string;
	children: ReactNode;
}) {
	return (
		<Toggle
			size='sm'
			variant='outline'
			pressed={on}
			onPressedChange={onClick}
			title={title}
			className='h-7 rounded-full bg-card px-3 data-[state=on]:border-primary data-[state=on]:bg-accent data-[state=on]:font-semibold'>
			{children}
		</Toggle>
	);
}
