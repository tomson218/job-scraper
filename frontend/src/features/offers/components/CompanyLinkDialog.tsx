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
import { usePatchOffer } from '@/features/offers/api/mutations/usePatchOffer';
import type { Filters, Paging } from '@/features/offers/types/filters';
import type { Offer } from '@/features/offers/types/offer';
import { t } from '@/shared/translations/translate';

const isHttpUrl = (s: string) => /^https?:\/\/\S+$/i.test(s);
const isEmpty = (s: string) => s === '';

interface Props {
	offer: Offer | null;
	filters: Filters;
	paging: Paging;
	onClose: () => void;
}

/** Manually adding / changing the link to the offer on the employer’s site (an alternative to the job board link). */
export function CompanyLinkDialog({ offer, filters, paging, onClose }: Props) {
	const patch = usePatchOffer(filters, paging);
	const [url, setUrl] = useState<string>(offer?.company_url ?? '');
	// another offer in the dialog -> its link (state adjusted during render, not in an effect)
	const [shown, setShown] = useState<Offer | null>(offer);
	if (offer !== shown) {
		setShown(offer);
		setUrl(offer?.company_url ?? '');
	}

	const value = url.trim();
	const isValid = isEmpty(value) || isHttpUrl(value);
	const description = `${offer?.title ?? ''} – ${offer?.company ?? ''}`;

	const save = () => {
		if (!offer) return;
		patch.mutate(
			{ uid: offer.uid, patch: { company_url: value } },
			{
				onSuccess: () => {
					toast.success(t('Link saved'));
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
						<DialogTitle>{t('Link to the employer’s site')}</DialogTitle>
						<DialogDescription className='line-clamp-2'>{description}</DialogDescription>
					</DialogHeader>
					<Input
						type='url'
						autoFocus
						value={url}
						onChange={e => setUrl(e.target.value)}
						aria-invalid={!isValid}
						placeholder={t('https://careers.company.com/job/…')}
						aria-label={t('Offer address on the employer’s site')}
					/>
					<small className='text-hint'>
						{t(
							'An empty field removes the link. A link found automatically never overwrites one entered by hand.',
						)}
					</small>
					<DialogFooter>
						<Button type='button' variant='outline' onClick={onClose}>
							{t('Cancel')}
						</Button>
						<Button type='submit' disabled={!isValid || patch.isPending}>
							{t('Save')}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
