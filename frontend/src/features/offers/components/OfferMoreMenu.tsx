import { CalendarClock, Check, Ellipsis, FileText, History, Link2, NotebookPen, SquarePen, Undo2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { useIsAdmin } from '@/features/auth/hooks/useIsAdmin';
import { BlockCompanyItem } from '@/features/offers/components/BlockCompanyItem';
import type { OfferAction } from '@/features/offers/types/actions';
import type { Offer } from '@/features/offers/types/offer';
import { t } from '@/shared/translations/translate';

interface Props {
	offer: Offer;
	act: (action: OfferAction) => () => void;
}

const isApplied = (o: Offer) => o.status === 'applied';
const hasSavedText = (o: Offer) => !!o.has_text;
const hasHistory = (o: Offer) => !!o.status_changed;
const canPlanInterview = (o: Offer) => ['applied', 'interview'].includes(o.status);
const hasEmployerUrl = (o: Offer) => !!o.company_url;

/**
 * The rarer actions of an offer behind one "⋯" button, so the card shows Apply and the four quick toggles only:
 * marking as applied without the Apply flow, note, interview date, history, saved text, the employer link and edit
 * (admin), and "Block company" last, apart from the rest.
 */
export function OfferMoreMenu({ offer: o, act }: Props) {
	// the employer link and the offer itself are shared by every account – only an admin changes them
	const admin = useIsAdmin();
	return (
		<DropdownMenu modal={false}>
			<DropdownMenuTrigger asChild>
				<Button
					variant='ghost'
					size='icon-sm'
					className='text-muted-foreground max-md:size-9'
					aria-label={t('More actions')}
					title={t('More actions')}>
					<Ellipsis />
				</Button>
			</DropdownMenuTrigger>
			<DropdownMenuContent align='end'>
				<DropdownMenuItem onSelect={act('applied')}>
					{isApplied(o) ? <Undo2 /> : <Check />} {isApplied(o) ? t('Mark not applied') : t('Mark applied')}
				</DropdownMenuItem>
				<DropdownMenuItem onSelect={act('note')}>
					<NotebookPen /> {t('Note')}
				</DropdownMenuItem>
				{canPlanInterview(o) && (
					<DropdownMenuItem onSelect={act('interview_date')}>
						<CalendarClock /> {t('Interview date')}
					</DropdownMenuItem>
				)}
				{hasHistory(o) && (
					<DropdownMenuItem onSelect={act('history')}>
						<History /> {t('History')}
					</DropdownMenuItem>
				)}
				{hasSavedText(o) && (
					<DropdownMenuItem onSelect={act('text')}>
						<FileText /> {t('Offer text (saved)')}
					</DropdownMenuItem>
				)}
				{admin && (
					<DropdownMenuItem onSelect={act('company_link')}>
						<Link2 />{' '}
						{hasEmployerUrl(o)
							? t('Change the link to the employer’s site')
							: t('Link to the employer’s site')}
					</DropdownMenuItem>
				)}
				{admin && (
					<DropdownMenuItem onSelect={act('edit_offer')}>
						<SquarePen /> {t('Edit offer')}
					</DropdownMenuItem>
				)}
				{o.company && (
					<>
						<DropdownMenuSeparator />
						<BlockCompanyItem company={o.company} />
					</>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
