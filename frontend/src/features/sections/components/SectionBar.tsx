import { useState } from 'react';
import { FolderOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { ChipRow } from '@/shared/components/ChipRow';
import { useConfirm } from '@/shared/components/Confirm';
import { FilterChip } from '@/features/offers/components/FilterChip';
import { offersPath } from '@/features/offers/filters/url';
import type { Filters } from '@/features/offers/types/filters';
import type { FiltersUpdate } from '@/features/offers/types/ui';
import { useCreateSection } from '@/features/sections/api/mutations/useCreateSection';
import { useDeleteSection } from '@/features/sections/api/mutations/useDeleteSection';
import { useRenameSection } from '@/features/sections/api/mutations/useRenameSection';
import { useSections } from '@/features/sections/api/queries/useSections';
import { SectionNameDialog } from '@/features/sections/components/SectionNameDialog';
import type { Section } from '@/features/sections/types/section';
import { t } from '@/shared/translations/translate';

type DialogMode = 'new' | 'rename' | null;

/**
 * "My sections": the user's own named lists of offers. Opening one shows all its offers (the "All" tab);
 * selected offers are added from the bar at the bottom.
 */
export function SectionBar({ filters: f, update }: { filters: Filters; update: FiltersUpdate }) {
	const { data: sections = [] } = useSections();
	const navigate = useNavigate();
	const confirm = useConfirm();
	const create = useCreateSection();
	const rename = useRenameSection();
	const remove = useDeleteSection();
	const [dialog, setDialog] = useState<DialogMode>(null);
	const current = sections.find(s => s.id === f.section) ?? null;
	const isCurrent = (s: Section) => s.id === f.section;
	const isRenaming = dialog === 'rename';
	const dialogTitle = isRenaming ? t('Rename the section') : t('New section');
	const dialogDescription = isRenaming
		? t('The offers of the section stay in it.')
		: t('An empty list of offers – add offers to it by selecting them in the list.');

	const pick = (s: Section) => {
		if (isCurrent(s)) return update({ section: 0 });
		navigate(offersPath({ ...f, status: 'all', section: s.id }));
	};

	const saveName = (name: string) => {
		const done = {
			onSuccess: () => setDialog(null),
			onError: (e: Error) => toast.error(t('Not saved: {message}', { message: e.message })),
		};
		if (isRenaming && current) return rename.mutate({ id: current.id, name }, done);
		create.mutate({ name }, done);
	};

	const deleteCurrent = async (s: Section) => {
		const ok = await confirm(
			t('Delete the section "{name}"?', { name: s.name }),
			t('Only the list goes – its offers keep their status, star and note.'),
		);
		if (!ok) return;
		remove.mutate(s.id, {
			onSuccess: () => {
				update({ section: 0 });
				toast.success(t('Section "{name}" deleted', { name: s.name }));
			},
			onError: e => toast.error(e.message),
		});
	};

	return (
		<nav aria-label={t('My sections')} className='flex flex-wrap items-start gap-1.5 pt-3 md:flex-nowrap'>
			<FolderOpen className='mt-1.5 size-4 shrink-0 text-muted-foreground' aria-hidden='true' />
			<span className='mr-1 shrink-0 text-sm leading-7 font-semibold'>{t('My sections')}</span>
			<ChipRow className='basis-full md:flex-1 md:basis-auto' rowClassName='md:gap-1.5'>
				{sections.map(s => (
					<FilterChip key={s.id} on={isCurrent(s)} onClick={() => pick(s)}>
						{s.name}
						<span className='font-normal text-muted-foreground'>{s.count}</span>
					</FilterChip>
				))}
				<Button variant='ghost' size='sm' className='h-7' onClick={() => setDialog('new')}>
					<Plus /> {t('New section')}
				</Button>
				{current && (
					<Button
						variant='ghost'
						size='icon-sm'
						aria-label={t('Rename the section "{name}"', { name: current.name })}
						onClick={() => setDialog('rename')}>
						<Pencil />
					</Button>
				)}
				{current && (
					<Button
						variant='ghost'
						size='icon-sm'
						className='text-destructive hover:text-destructive'
						disabled={remove.isPending}
						aria-label={t('Delete the section "{name}"', { name: current.name })}
						onClick={() => deleteCurrent(current)}>
						<Trash2 />
					</Button>
				)}
			</ChipRow>
			<SectionNameDialog
				open={dialog !== null}
				title={dialogTitle}
				description={dialogDescription}
				initialName={isRenaming ? (current?.name ?? '') : ''}
				busy={create.isPending || rename.isPending}
				onSubmit={saveName}
				onClose={() => setDialog(null)}
			/>
		</nav>
	);
}
