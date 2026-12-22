import { FileCheck2, TriangleAlert } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { cn } from '@/shared/lib/utils';
import { dateTime } from '@/shared/lib/format';
import { chip } from '@/features/offers/common/chip';
import { BadgeItem } from '@/features/offers/components/BadgeItem';
import { InterviewBadge } from '@/features/offers/components/InterviewBadge';
import { RepostBadge } from '@/features/offers/components/RepostBadge';
import { StarredBadge, StatusBadge } from '@/features/offers/components/StatusBadge';
import type { CvNames, SourceNames } from '@/features/offers/types/ui';
import type { Offer } from '@/features/offers/types/offer';
import { t } from '@/shared/translations/translate';

interface Props {
	offer: Offer;
	isNew: boolean;
	sourceNames: SourceNames;
	cvNames: CvNames;
}

/** Why the offer counts as expired and since when (the online check's note and the end date). */
function expiredTitle(o: Offer): string {
	const ended = o.expired_at ? t('Ended: {when}', { when: dateTime(o.expired_at) }) : '';
	return [o.alive_note ?? '', ended].filter(Boolean).join('\n');
}

/** Badges about the offer itself: expired, new, status, starred, CV sent, job boards, copies. */
export function OfferStateBadges({ offer: o, isNew, sourceNames: names, cvNames }: Props) {
	const dead = o.alive === 'dead';
	const starred = !!o.starred;
	// the date is kept after a rejection, but there is nothing to remind about any more
	const interviewAt = o.status === 'interview' ? o.interview_at : null;
	const variantsText = t('{count} variant|{count} variants', { count: o.variants ?? 0 });
	return (
		<>
			{dead && (
				<BadgeItem>
					<Badge
						variant='outline'
						className={cn(
							chip,
							'border-destructive bg-destructive/10 font-bold tracking-wide text-destructive',
						)}
						data-status='expired'
						title={expiredTitle(o)}>
						<TriangleAlert /> {t('EXPIRED')}
					</Badge>
				</BadgeItem>
			)}
			{isNew && (
				<BadgeItem>
					<Badge variant='outline' className={cn(chip, 'border-primary/50 font-semibold text-primary')}>
						{t('NEW')}
					</Badge>
				</BadgeItem>
			)}
			<BadgeItem>
				<StatusBadge status={o.status} />
			</BadgeItem>
			{interviewAt && (
				<BadgeItem>
					<InterviewBadge uid={o.uid} at={interviewAt} />
				</BadgeItem>
			)}
			{starred && (
				<BadgeItem>
					<StarredBadge />
				</BadgeItem>
			)}
			{o.repost && (
				<BadgeItem>
					<RepostBadge repost={o.repost} sourceName={names[o.repost.source] ?? o.repost.source} />
				</BadgeItem>
			)}
			{o.applied_cv && (
				<BadgeItem>
					<Badge
						variant='outline'
						className={cn(chip, 'border-primary text-primary')}
						title={t('CV sent with this application')}>
						<FileCheck2 /> {t('CV sent: {name}', { name: cvNames[o.applied_cv] ?? o.applied_cv })}
					</Badge>
				</BadgeItem>
			)}
			<BadgeItem>
				<Badge variant='outline' className={cn(chip, 'text-muted-foreground')}>
					{names[o.source] ?? o.source}
				</Badge>
			</BadgeItem>
			{o.also_on?.map(d => (
				<BadgeItem key={d.url}>
					<Badge variant='outline' className={cn(chip, 'text-muted-foreground')} asChild>
						<a
							href={d.url}
							target='_blank'
							rel='noopener noreferrer'
							title={t('The same offer on another job board')}>
							+ {names[d.source] ?? d.source}
						</a>
					</Badge>
				</BadgeItem>
			))}
			{!!o.variants && (
				<BadgeItem>
					<Badge
						variant='secondary'
						className={chip}
						title={t(
							'This many copies of the ad (e.g. one entry per city) were collapsed into this offer',
						)}>
						+{variantsText}
					</Badge>
				</BadgeItem>
			)}
		</>
	);
}
