import { useEffect, useState } from 'react';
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

const isHttpUrl = (s: string) => /^https?:\/\/\S+$/i.test(s);
const isEmpty = (s: string) => s === '';

interface Props {
	offer: Offer | null;
	filters: Filters;
	paging: Paging;
	onClose: () => void;
}

/** Manually adding / changing the link to the offer on the employer's site (an alternative to the job board link). */
export function CompanyLinkDialog({ offer, filters, paging, onClose }: Props) {
	const patch = usePatchOffer(filters, paging);
	const [url, setUrl] = useState<string>('');
	useEffect(() => setUrl(offer?.company_url ?? ''), [offer]);

	const value = url.trim();
	const isValid = isEmpty(value) || isHttpUrl(value);
	const description = `${offer?.title ?? ''} – ${offer?.company ?? ''}`;

	const save = () => {
		if (!offer) return;
		patch.mutate(
			{ uid: offer.uid, patch: { company_url: value } },
			{
				onSuccess: () => {
					toast.success('Link zapisany');
					onClose();
				},
				onError: e => toast.error('Nie zapisano: ' + e.message),
			},
		);
	};

	return (
		<Dialog open={!!offer} onOpenChange={open => !open && onClose()}>
			<DialogContent className='sm:max-w-lg'>
				<form
					className='grid gap-4'
					onSubmit={e => {
						e.preventDefault();
						save();
					}}>
					<DialogHeader>
						<DialogTitle>Link do strony pracodawcy</DialogTitle>
						<DialogDescription className='line-clamp-2'>{description}</DialogDescription>
					</DialogHeader>
					<Input
						type='url'
						autoFocus
						value={url}
						onChange={e => setUrl(e.target.value)}
						aria-invalid={!isValid}
						placeholder='https://kariera.firma.pl/oferta/…'
						aria-label='Adres oferty na stronie pracodawcy'
					/>
					<small className='text-xs text-muted-foreground'>
						Puste pole usuwa link. Link znaleziony automatycznie nie nadpisze wpisanego ręcznie.
					</small>
					<DialogFooter>
						<Button type='button' variant='outline' onClick={onClose}>
							Anuluj
						</Button>
						<Button type='submit' disabled={!isValid || patch.isPending}>
							Zapisz
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
