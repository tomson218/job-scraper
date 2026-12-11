import { FileCheck2, TriangleAlert } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { cn } from '@/shared/lib/utils';
import { chip } from '@/features/offers/common/chip';
import { BadgeItem } from '@/features/offers/components/BadgeItem';
import { InterviewBadge } from '@/features/offers/components/InterviewBadge';
import { RepostBadge } from '@/features/offers/components/RepostBadge';
import { StarredBadge, StatusBadge } from '@/features/offers/components/StatusBadge';
import { countOf } from '@/shared/common/countOf';
import type { CvNames, SourceNames } from '@/features/offers/types/ui';
import type { Offer } from '@/features/offers/types/offer';

interface Props {
	offer: Offer;
	isNew: boolean;
	sourceNames: SourceNames;
	cvNames: CvNames;
}

/** Badges about the offer itself: expired, new, status, starred, CV sent, job boards, copies. */
export function OfferStateBadges({ offer: o, isNew, sourceNames: names, cvNames }: Props) {
	const dead = o.alive === 'dead';
	const starred = !!o.starred;
	// the date is kept after a rejection, but there is nothing to remind about any more
	const interviewAt = o.status === 'interview' ? o.interview_at : null;
	const variantsText = countOf(o.variants ?? 0, 'variant');
	return (
		<>
			{dead && (
				<BadgeItem>
					<Badge
						variant='outline'
						className={cn(chip, 'border-destructive font-semibold text-destructive')}
						title={o.alive_note ?? ''}>
						<TriangleAlert /> probably expired
					</Badge>
				</BadgeItem>
			)}
			{isNew && (
				<BadgeItem>
					<Badge className={cn(chip, 'font-bold tracking-wide')}>NEW</Badge>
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
						title='CV sent with this application'>
						<FileCheck2 /> CV sent: {cvNames[o.applied_cv] ?? o.applied_cv}
					</Badge>
				</BadgeItem>
			)}
			<BadgeItem>
				<Badge variant='secondary' className={cn(chip, 'font-semibold')}>
					{names[o.source] ?? o.source}
				</Badge>
			</BadgeItem>
			{o.also_on?.map(d => (
				<BadgeItem key={d.url}>
					<Badge variant='secondary' className={chip} asChild>
						<a
							href={d.url}
							target='_blank'
							rel='noopener noreferrer'
							title='The same offer on another job board'>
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
						title='This many copies of the ad (e.g. one entry per city) were collapsed into this offer'>
						+{variantsText}
					</Badge>
				</BadgeItem>
			)}
		</>
	);
}
