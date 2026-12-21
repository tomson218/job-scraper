import { CalendarClock } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { cn } from '@/shared/lib/utils';
import { interviewFileUrl } from '@/features/offers/api/links';
import { chip } from '@/features/offers/common/chip';
import { interviewReminder, type InterviewTiming } from '@/features/offers/lib/interview';
import type { Offer } from '@/features/offers/types/offer';
import { t } from '@/shared/translations/translate';

const TIMING_CLASS: Record<InterviewTiming, string> = {
	past: 'text-muted-foreground',
	today: 'border-warn bg-warn/15 text-warn',
	tomorrow: 'border-warn text-warn',
	later: 'border-primary text-primary',
};

/** The interview reminder of an offer; clicking it downloads the calendar file. */
export function InterviewBadge({ uid, at }: { uid: Offer['uid']; at: string }) {
	const reminder = interviewReminder(at, new Date());
	const url = interviewFileUrl(uid);
	return (
		<Badge variant='outline' className={cn(chip, 'font-semibold', TIMING_CLASS[reminder.timing])} asChild>
			<a href={url} download title={t('Add to your calendar (.ics)')}>
				<CalendarClock /> {reminder.text}
			</a>
		</Badge>
	);
}
