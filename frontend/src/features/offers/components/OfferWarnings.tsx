import { AlarmClock, Ban, Bot } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { cn } from '@/shared/lib/utils';
import { chip } from '@/features/offers/common/chip';
import { BadgeItem } from '@/features/offers/components/BadgeItem';
import { RequirementsBadge } from '@/features/offers/components/RequirementsBadge';
import type { Offer } from '@/features/offers/types/offer';
import { t } from '@/shared/translations/translate';

const isFollowupDue = (o: Offer) => o.followup_due != null;
const hasRequirementIssues = (o: Offer) => (o.req_issues ?? []).length > 0;
const isYearsKnown = (o: Offer) => o.req_years != null;
const isStarred = (o: Offer) => !!o.starred;

/** What needs the user's attention, as badges: unknown experience, a due follow-up, unmet requirements, excluding
 * phrases in the text, and the automatic rule that changed the offer. */
export function OfferWarnings({ offer: o }: { offer: Offer }) {
	const followupDue = isFollowupDue(o);
	const followupText = t('{count} day without a reply|{count} days without a reply', { count: o.followup_due ?? 0 });
	const showReqIssues = hasRequirementIssues(o);
	const reqIssues = o.req_issues ?? [];
	// "? experience" only on starred offers – there it matters whether the offer really is for a junior
	const showYearsUnknown = isStarred(o) && !isYearsKnown(o);
	const flags = o.content_flags ?? [];
	const hasFlags = flags.length > 0;
	const flagsText = t('in the text: {flags}', { flags: flags.join(', ') });
	const ruleTitle = t('Changed automatically by the rule "{name}"', { name: o.rule_name ?? '' });
	return (
		<>
			{showYearsUnknown && (
				<BadgeItem>
					<Badge
						variant='outline'
						className={cn(chip, 'border-warn text-warn')}
						title={t(
							'The offer does not state the required years of experience (or its page has not been checked yet)',
						)}>
						{t('? experience')}
					</Badge>
				</BadgeItem>
			)}
			{followupDue && (
				<BadgeItem>
					<Badge className={cn(chip, 'bg-warn font-semibold text-white')} title={t('Time for a follow-up')}>
						<AlarmClock /> {followupText}
					</Badge>
				</BadgeItem>
			)}
			{showReqIssues && (
				<BadgeItem>
					<RequirementsBadge issues={reqIssues} />
				</BadgeItem>
			)}
			{hasFlags && (
				<BadgeItem>
					<Badge variant='outline' className={cn(chip, 'border-destructive text-destructive')}>
						<Ban /> {flagsText}
					</Badge>
				</BadgeItem>
			)}
			{o.rule_name && (
				<BadgeItem>
					<Badge variant='outline' className={chip} title={ruleTitle}>
						<Bot /> {o.rule_name}
					</Badge>
				</BadgeItem>
			)}
		</>
	);
}
