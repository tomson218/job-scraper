import { Handshake, MailCheck, MessageSquare, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import type { OfferAction } from '@/features/offers/types/actions';

interface Props {
	act: (action: OfferAction) => () => void;
}

/** "Reply from the company?" – the follow-up buttons of an applied offer. */
export function FollowupMenu({ act }: Props) {
	return (
		<menu className='col-start-2 -col-end-1 flex flex-wrap items-center gap-1.5' aria-label='Follow-up'>
			<li className='text-xs font-semibold text-muted-foreground'>Reply from the company?</li>
			<li>
				<Button variant='outline' size='sm' onClick={act('followup:reminded')}>
					<MailCheck /> Sent a reminder
				</Button>
			</li>
			<li>
				<Button variant='outline' size='sm' onClick={act('followup:replied')}>
					<MessageSquare /> They replied
				</Button>
			</li>
			<li>
				<Button variant='outline' size='sm' onClick={act('followup:interview')}>
					<Handshake /> Interview
				</Button>
			</li>
			<li>
				<Button variant='outline' size='sm' onClick={act('followup:declined')}>
					<X /> They declined
				</Button>
			</li>
		</menu>
	);
}
