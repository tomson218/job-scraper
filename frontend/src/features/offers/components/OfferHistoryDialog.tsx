import { Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/shared/components/ui/dialog';
import { dateTime } from '@/shared/lib/format';
import { useOfferHistory } from '@/features/offers/api/queries/useOfferHistory';
import type { OfferEvent } from '@/features/offers/types/history';
import type { Offer } from '@/features/offers/types/offer';
import type { CvNames } from '@/features/offers/types/ui';

import type { TextKey } from '@/shared/translations/dictionary';
import { t } from '@/shared/translations/translate';

interface Props {
	offer: Offer | null;
	cvNames: CvNames;
	onClose: () => void;
}

const EVENT_LABEL: Record<OfferEvent['event'], TextKey> = {
	new: 'Restored to new',
	interesting: 'Marked as interesting',
	applied: 'Applied',
	reminded: 'Sent a reminder',
	replied: 'The company replied',
	interview: 'Interview',
	rejected: 'Rejected',
	hidden: 'Hidden',
	expired: 'Expired',
};

/** "CV: Data" – a profile removed since then is shown by its id. */
function cvText(cv: OfferEvent['cv'], names: CvNames): string {
	if (!cv) return '';
	const name = names[cv] ?? cv;
	return `CV: ${name}`;
}

/** The application timeline of an offer: what happened, when and which CV was sent. */
export function OfferHistoryDialog({ offer, cvNames, onClose }: Props) {
	const history = useOfferHistory(offer?.uid ?? null);
	const events = history.data?.events ?? [];
	const isOpen = !!offer;
	const isLoading = history.isPending;
	const isEmpty = history.isSuccess && events.length === 0;
	const errorText = history.error
		? t('Could not load the history: {message}', { message: history.error.message })
		: '';
	const rows = events.map((e, i) => ({
		key: `${e.at}-${i}`,
		at: e.at,
		date: dateTime(e.at),
		label: t(EVENT_LABEL[e.event]),
		cv: cvText(e.cv, cvNames),
	}));

	const handleOpenChange = (open: boolean) => {
		if (!open) onClose();
	};

	return (
		<Dialog open={isOpen} onOpenChange={handleOpenChange}>
			<DialogContent>
				<DialogHeader>
					<DialogTitle className='line-clamp-2'>{offer?.title}</DialogTitle>
					<DialogDescription>
						{t('History')} · {offer?.company}
					</DialogDescription>
				</DialogHeader>
				{isLoading && <Loader2 className='mx-auto size-5 animate-spin' aria-label={t('loading')} />}
				{errorText && <p role='alert'>{errorText}</p>}
				{isEmpty && <p>{t('Nothing has happened with this offer yet.')}</p>}
				<ol className='max-h-[60vh] overflow-y-auto border-l pl-4 text-sm' aria-label={t('History')}>
					{rows.map(row => (
						<li key={row.key} className='py-1.5'>
							<span className='font-semibold'>{row.label}</span>
							{row.cv && <span className='ml-2'>{row.cv}</span>}
							<time className='block text-xs text-muted-foreground' dateTime={row.at}>
								{row.date}
							</time>
						</li>
					))}
				</ol>
			</DialogContent>
		</Dialog>
	);
}
