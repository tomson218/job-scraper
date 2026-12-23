import { toast } from 'sonner';
import { useAddToSection } from '@/features/sections/api/mutations/useAddToSection';
import { useCreateSection } from '@/features/sections/api/mutations/useCreateSection';
import { SectionNameDialog } from '@/features/sections/components/SectionNameDialog';
import type { Offer } from '@/features/offers/types/offer';
import { t } from '@/shared/translations/translate';

interface Props {
	/** the selected offers; the dialog is open when the list is not empty */
	uids: Offer['uid'][];
	onClose: () => void;
	/** after the offers were added (e.g. clearing the selection) */
	onDone: () => void;
}

/** Makes a new named section and puts the selected offers in it. */
export function NewSectionDialog({ uids, onClose, onDone }: Props) {
	const create = useCreateSection();
	const add = useAddToSection();
	const busy = create.isPending || add.isPending;

	const save = async (name: string) => {
		try {
			const section = await create.mutateAsync({ name });
			const r = await add.mutateAsync({ sectionId: section.id, uids });
			toast.success(
				t('Added {count} offer to "{name}"|Added {count} offers to "{name}"', { count: r.updated, name }),
			);
			onDone();
			onClose();
		} catch (e) {
			toast.error(t('Not saved: {message}', { message: (e as Error).message }));
		}
	};

	return (
		<SectionNameDialog
			open={uids.length > 0}
			title={t('New section')}
			description={t(
				'Name your own list of offers – the {count} selected offer goes into it. Its status, star and note stay as they are.|Name your own list of offers – the {count} selected offers go into it. Their status, star and note stay as they are.',
				{ count: uids.length },
			)}
			initialName=''
			busy={busy}
			onSubmit={save}
			onClose={onClose}
		/>
	);
}
