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
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { usePatchOffer } from '@/features/offers/api/mutations/usePatchOffer';
import type { Filters, Paging } from '@/features/offers/types/filters';
import type { Offer } from '@/features/offers/types/offer';
import type { OfferPatch } from '@/features/offers/types/requests';

interface Props {
	offer: Offer | null;
	filters: Filters;
	paging: Paging;
	onClose: () => void;
}

/** Sets or removes the interview date; setting it moves the offer to "Interview". */
export function InterviewDialog({ offer, filters, paging, onClose }: Props) {
	const patch = usePatchOffer(filters, paging);
	const [at, setAt] = useState(offer?.interview_at ?? '');
	// another offer in the dialog -> its date (state adjusted during render, not in an effect)
	const [shown, setShown] = useState<Offer | null>(offer);
	if (offer !== shown) {
		setShown(offer);
		setAt(offer?.interview_at ?? '');
	}
	const isOpen = !!offer;
	const hasSavedDate = !!offer?.interview_at;
	const isSaveBlocked = !at || patch.isPending;

	const save = (change: OfferPatch, message: string) => {
		if (!offer) return;
		patch.mutate(
			{ uid: offer.uid, patch: change },
			{
				onSuccess: () => {
					toast.success(message);
					onClose();
				},
				onError: e => toast.error('Not saved: ' + e.message),
			},
		);
	};

	const handleOpenChange = (open: boolean) => {
		if (!open) onClose();
	};

	return (
		<Dialog open={isOpen} onOpenChange={handleOpenChange}>
			<DialogContent className='sm:max-w-md'>
				<form
					className='stack'
					onSubmit={e => {
						e.preventDefault();
						save({ interview_at: at, status: 'interview' }, 'Interview saved – good luck!');
					}}>
					<DialogHeader>
						<DialogTitle>Interview</DialogTitle>
						<DialogDescription className='line-clamp-2'>{offer?.title}</DialogDescription>
					</DialogHeader>
					<Label className='stack-xs'>
						Date and time
						<Input type='datetime-local' value={at} onChange={e => setAt(e.target.value)} />
					</Label>
					<p className='text-hint'>
						The offer moves to the Interview status. Click the reminder on the offer to add it to your
						calendar.
					</p>
					<DialogFooter>
						{hasSavedDate && (
							<Button
								type='button'
								variant='ghost'
								onClick={() => save({ interview_at: null }, 'Interview date removed')}>
								Remove date
							</Button>
						)}
						<Button type='button' variant='outline' onClick={onClose}>
							Cancel
						</Button>
						<Button type='submit' disabled={isSaveBlocked}>
							Save
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
