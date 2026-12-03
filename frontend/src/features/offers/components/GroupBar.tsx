import type { ReactNode } from 'react';
import { Briefcase, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { Toggle } from '@/shared/components/ui/toggle';
import { useConfirm } from '@/shared/components/Confirm';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import { useBulkUpdate } from '@/features/offers/api/mutations/useBulkUpdate';
import { useFetchMatchingUids } from '@/features/offers/api/queries/useMatchingUids';
import type { Filters } from '@/features/offers/types/filters';
import type { FiltersUpdate } from '@/features/offers/types/ui';

/**
 * Job group tabs (Ustawienia → Grupy stanowisk), e.g. "Magazyn", "Data / BI".
 * The selected group filters the list; "Odrzuć wszystkie z grupy" moves the matching offers to rejected.
 */
export function GroupBar({ filters: f, update }: { filters: Filters; update: FiltersUpdate }) {
	const { data: meta } = useMeta();
	const confirm = useConfirm();
	const bulk = useBulkUpdate();
	const fetchUids = useFetchMatchingUids();
	const groups = meta?.title_groups ?? [];
	if (!groups.length) return null;

	const rejectGroup = async () => {
		try {
			const { uids, total } = await fetchUids(f);
			if (!total) return void toast('Nic do odrzucenia');
			if (
				!(await confirm(
					`Odrzucić ${total} ofert z grupy „${f.group}”?`,
					'Dotyczy wszystkich ofert pasujących do bieżących filtrów i zakładki, także z innych stron.',
				))
			)
				return;
			bulk.mutate(
				{ uids, status: 'rejected' },
				{
					onSuccess: r => toast.success(`Odrzucono ${r.updated} ofert`),
					onError: e => toast.error(e.message),
				},
			);
		} catch (e) {
			toast.error('Nie udało się pobrać listy ofert: ' + (e as Error).message);
		}
	};

	return (
		<nav aria-label='Grupy stanowisk' className='flex flex-wrap items-center gap-1.5 pt-3'>
			<Briefcase className='size-4 text-muted-foreground' aria-hidden='true' />
			<span className='mr-1 text-sm font-semibold'>Stanowiska</span>
			<GroupChip on={!f.group} onClick={() => update({ group: '' })}>
				wszystkie
			</GroupChip>
			{groups.map(g => (
				<GroupChip
					key={g.name}
					on={f.group.toLowerCase() === g.name.toLowerCase()}
					title={`Tytuł zawiera: ${g.patterns.join(', ')}`}
					onClick={() => update({ group: f.group.toLowerCase() === g.name.toLowerCase() ? '' : g.name })}>
					{g.name}
					<span className='font-normal text-muted-foreground'>{g.count}</span>
				</GroupChip>
			))}
			{f.group && !['rejected', 'hidden'].includes(f.status) && (
				<Button
					variant='ghost'
					size='sm'
					className='h-7 text-destructive hover:text-destructive'
					disabled={bulk.isPending}
					onClick={rejectGroup}
					title='Przenosi wszystkie oferty z tej grupy (po bieżących filtrach) do odrzuconych'>
					{bulk.isPending ? <Loader2 className='animate-spin' /> : <X />} Odrzuć wszystkie z grupy
				</Button>
			)}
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
