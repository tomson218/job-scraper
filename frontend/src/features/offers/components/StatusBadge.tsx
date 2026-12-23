import { Star } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { cn } from '@/shared/lib/utils';
import { STATUS_LABEL } from '@/features/offers/lib/format';
import type { OfferStatus } from '@/features/offers/types/status';
import { t } from '@/shared/translations/translate';

const chip = 'h-5 rounded-md px-1.5 text-[11.5px] font-semibold';

/** One colour per status, so interesting / applied / interview offers stand out in the list. */
const STATUS_COLOR: Record<Exclude<OfferStatus, 'new'>, string> = {
	interesting: 'border-sky-300 bg-sky-100 text-sky-800 dark:border-sky-700 dark:bg-sky-950 dark:text-sky-200',
	applied:
		'border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-200',
	interview:
		'border-violet-300 bg-violet-100 text-violet-800 dark:border-violet-700 dark:bg-violet-950 dark:text-violet-200',
	rejected: 'border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300',
	hidden: 'border-border bg-muted text-muted-foreground',
	expired: 'border-destructive font-bold tracking-wide text-destructive uppercase',
};

const STARRED_COLOR = 'border-star bg-star/15 text-star';

const isNew = (status: OfferStatus): status is 'new' => status === 'new';
// an expired offer already has the EXPIRED badge (OfferStateBadges)
const hasOwnBadge = (status: OfferStatus) => isNew(status) || status === 'expired';

/** The offer's status as a coloured badge ("new" / "expired" offers get none – they have the NEW / EXPIRED badge). */
export function StatusBadge({ status }: { status: OfferStatus }) {
	if (hasOwnBadge(status)) return null;
	return (
		<Badge variant='outline' className={cn(chip, STATUS_COLOR[status])} data-status={status}>
			{t(STATUS_LABEL[status])}
		</Badge>
	);
}

/** A starred (favourite) offer, in the star colour. */
export function StarredBadge() {
	return (
		<Badge variant='outline' className={cn(chip, STARRED_COLOR)} data-status='starred'>
			<Star className='fill-current' /> {t('Starred')}
		</Badge>
	);
}
