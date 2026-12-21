import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/shared/components/ui/dialog';
import { Textarea } from '@/shared/components/ui/textarea';
import { usePatchOffer } from '@/features/offers/api/mutations/usePatchOffer';
import type { Filters, Paging } from '@/features/offers/types/filters';
import type { Offer } from '@/features/offers/types/offer';
import { t } from '@/shared/translations/translate';

export function NoteDialog({
	offer,
	filters,
	paging,
	onClose,
}: {
	offer: Offer | null;
	filters: Filters;
	paging: Paging;
	onClose: () => void;
}) {
	const patch = usePatchOffer(filters, paging);
	const [text, setText] = useState<NonNullable<Offer['note']>>(offer?.note ?? '');
	// another offer in the dialog -> its note (state adjusted during render, not in an effect)
	const [shown, setShown] = useState<Offer | null>(offer);
	if (offer !== shown) {
		setShown(offer);
		setText(offer?.note ?? '');
	}

	const save = () => {
		if (!offer) return;
		patch.mutate(
			{ uid: offer.uid, patch: { note: text.trim() } },
			{
				onSuccess: () => {
					toast.success(t('Note saved'));
					onClose();
				},
				onError: e => toast.error(t('Not saved: {message}', { message: e.message })),
			},
		);
	};

	const handleOpenChange = (open: boolean) => {
		if (!open) onClose();
	};

	return (
		<Dialog open={!!offer} onOpenChange={handleOpenChange}>
			<DialogContent className='sm:max-w-lg'>
				<form
					className='stack'
					onSubmit={e => {
						e.preventDefault();
						save();
					}}>
					<DialogHeader>
						<DialogTitle>{t('Note')}</DialogTitle>
						<DialogDescription className='line-clamp-2'>{offer?.title}</DialogDescription>
					</DialogHeader>
					<Textarea
						rows={6}
						className='field-sizing-fixed'
						autoFocus
						value={text}
						onChange={e => setText(e.target.value)}
						placeholder={t('e.g. CV sent 05.11, interview on Friday, contact: …')}
					/>
					<DialogFooter>
						<Button type='button' variant='outline' onClick={onClose}>
							{t('Cancel')}
						</Button>
						<Button type='submit' disabled={patch.isPending}>
							{t('Save')}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
