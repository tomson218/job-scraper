import { Handshake, MailCheck, MessageSquare, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import type { OfferAction } from '@/features/offers/types/actions';
import { t } from '@/shared/translations/translate';

interface Props {
	act: (action: OfferAction) => () => void;
}

/** "Reply from the company?" – the follow-up buttons of an applied offer. */
export function FollowupMenu({ act }: Props) {
	return (
		<menu className='col-start-2 -col-end-1 flex flex-wrap items-center gap-1.5' aria-label={t('Follow-up')}>
			<li className='text-xs font-semibold text-muted-foreground'>{t('Reply from the company?')}</li>
			<li>
				<Button variant='outline' size='sm' onClick={act('followup:reminded')}>
					<MailCheck /> {t('Sent a reminder')}
				</Button>
			</li>
			<li>
				<Button variant='outline' size='sm' onClick={act('followup:replied')}>
					<MessageSquare /> {t('They replied')}
				</Button>
			</li>
			<li>
				<Button variant='outline' size='sm' onClick={act('followup:interview')}>
					<Handshake /> {t('Interview')}
				</Button>
			</li>
			<li>
				<Button variant='outline' size='sm' onClick={act('followup:declined')}>
					<X /> {t('They declined')}
				</Button>
			</li>
		</menu>
	);
}
