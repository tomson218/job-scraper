import { Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/components/ui/dialog';
import { dateTime } from '@/shared/lib/format';
import { useOfferText } from '@/features/offers/api/queries/useOfferText';
import type { Offer } from '@/features/offers/types/offer';
import { t } from '@/shared/translations/translate';

/** The saved offer page text – readable before an interview even when the offer is gone from the job board. */
export function OfferTextDialog({ offer, onClose }: { offer: Offer | null; onClose: () => void }) {
	const text = useOfferText(offer?.uid ?? null);
	const savedAt = text.data ? t('Saved {when}', { when: dateTime(text.data.saved_at) }) : '';
	const isLoading = text.isPending;
	const errorText = text.error ? t('Could not load the text: {message}', { message: text.error.message }) : '';

	const handleOpenChange = (open: boolean) => {
		if (!open) onClose();
	};

	return (
		<Dialog open={!!offer} onOpenChange={handleOpenChange}>
			<DialogContent className='sm:max-w-3xl'>
				<DialogHeader>
					<DialogTitle className='line-clamp-2'>{offer?.title}</DialogTitle>
					<DialogDescription>
						{offer?.company} {savedAt}
					</DialogDescription>
				</DialogHeader>
				{isLoading && <Loader2 className='mx-auto size-5 animate-spin' aria-label={t('loading')} />}
				{errorText && <p role='alert'>{errorText}</p>}
				{text.data && (
					<article className='max-h-[65vh] overflow-y-auto text-sm leading-relaxed whitespace-pre-line'>
						{text.data.text}
					</article>
				)}
			</DialogContent>
		</Dialog>
	);
}
