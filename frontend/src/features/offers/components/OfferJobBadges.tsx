import { AlarmClock, Ban, Bot, Car } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { cn } from '@/shared/lib/utils';
import { chip } from '@/features/offers/common/chip';
import { BadgeItem } from '@/features/offers/components/BadgeItem';
import { EnglishBadge } from '@/features/offers/components/EnglishBadge';
import { RequirementsBadge } from '@/features/offers/components/RequirementsBadge';
import { EMPLOYMENT_BADGE, LEVEL_BADGE, isContractTag } from '@/features/offers/lib/format';
import { formatTravel, yearsText } from '@/features/offers/lib/offerTexts';
import { splitList } from '@/shared/lib/format';
import { label as tl, t } from '@/shared/translations/translate';
import type { LabelNames } from '@/features/offers/types/ui';
import type { Offer } from '@/features/offers/types/offer';

interface Props {
	offer: Offer;
	contractNames: LabelNames;
	/** where the driving distance is measured from */
	homeName: string;
}

const hasTravel = (o: Offer) => o.travel_km != null;
const isFollowupDue = (o: Offer) => o.followup_due != null;
const hasRequirementIssues = (o: Offer) => (o.req_issues ?? []).length > 0;
const isHybrid = (o: Offer) => o.work_mode === 'hybrid';
const isAbroad = (o: Offer) => !!o.abroad;
const isYearsKnown = (o: Offer) => o.req_years != null;
const isStarred = (o: Offer) => !!o.starred;

/** Badges about the job: contract, working time, level, work mode, commute, experience, English, warnings, technologies. */
export function OfferJobBadges({ offer: o, contractNames, homeName }: Props) {
	const kws = splitList(o.keywords);
	const kwLower = kws.map(k => k.toLowerCase());
	const tags = splitList(o.tags)
		.filter(t => !isContractTag(t) && !kwLower.includes(t.toLowerCase()))
		.slice(0, 6);
	const showTravel = hasTravel(o);
	const travelText = formatTravel(o);
	const travelTitle = t('Drive from {from} to: {to}', { from: homeName, to: o.travel_place ?? '' });
	const followupDue = isFollowupDue(o);
	const followupText = t('{count} day without a reply|{count} days without a reply', { count: o.followup_due ?? 0 });
	const showReqIssues = hasRequirementIssues(o);
	const reqIssues = o.req_issues ?? [];
	const showYears = isYearsKnown(o);
	// "? experience" only on starred offers – there it matters whether the offer really is for a junior
	const showYearsUnknown = isStarred(o) && !isYearsKnown(o);
	const flags = o.content_flags ?? [];
	const hasFlags = flags.length > 0;
	const flagsText = t('in the text: {flags}', { flags: flags.join(', ') });
	const ruleTitle = t('Changed automatically by the rule "{name}"', { name: o.rule_name ?? '' });
	return (
		<>
			{o.contracts.map(c => (
				<BadgeItem key={c}>
					<Badge
						variant='outline'
						className={cn(chip, c === 'uop' && 'border-primary font-semibold text-primary')}>
						{tl(contractNames[c] ?? c)}
					</Badge>
				</BadgeItem>
			))}
			{o.employment.map(e => (
				<BadgeItem key={e}>
					<Badge variant='outline' className={chip}>
						{tl(EMPLOYMENT_BADGE[e] ?? e)}
					</Badge>
				</BadgeItem>
			))}
			{o.level && (
				<BadgeItem>
					<Badge
						variant='secondary'
						className={cn(
							chip,
							o.level === 'junior' && 'bg-accent font-semibold text-primary',
							o.level === 'senior' && 'text-warn',
						)}>
						{t(LEVEL_BADGE[o.level])}
					</Badge>
				</BadgeItem>
			)}
			{!!o.remote && (
				<BadgeItem>
					<Badge variant='secondary' className={chip}>
						{t('Remote')}
					</Badge>
				</BadgeItem>
			)}
			{isHybrid(o) && (
				<BadgeItem>
					<Badge variant='secondary' className={chip}>
						{t('Hybrid')}
					</Badge>
				</BadgeItem>
			)}
			{isAbroad(o) && (
				<BadgeItem>
					<Badge variant='outline' className={chip} title={t('Located only abroad')}>
						{t('abroad')}
					</Badge>
				</BadgeItem>
			)}
			{showTravel && (
				<BadgeItem>
					<Badge variant='outline' className={chip} title={travelTitle}>
						<Car /> {travelText}
					</Badge>
				</BadgeItem>
			)}
			{showYears && (
				<BadgeItem>
					<Badge variant='outline' className={chip}>
						{yearsText(o)}
					</Badge>
				</BadgeItem>
			)}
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
			<BadgeItem>
				<EnglishBadge english={o.english} />
			</BadgeItem>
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
			{kws.map(k => (
				<BadgeItem key={'k' + k}>
					<Badge variant='outline' className={chip}>
						{k}
					</Badge>
				</BadgeItem>
			))}
			{tags.map(t => (
				<BadgeItem key={'t' + t}>
					<Badge variant='secondary' className={cn(chip, 'text-muted-foreground')}>
						{t}
					</Badge>
				</BadgeItem>
			))}
		</>
	);
}
