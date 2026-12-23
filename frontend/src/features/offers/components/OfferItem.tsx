import { memo } from 'react';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { cn } from '@/shared/lib/utils';
import { FollowupMenu } from '@/features/offers/components/FollowupMenu';
import { OfferActions } from '@/features/offers/components/OfferActions';
import { OfferAside } from '@/features/offers/components/OfferAside';
import { OfferCategory } from '@/features/offers/components/OfferCategory';
import { OfferJobBadges } from '@/features/offers/components/OfferJobBadges';
import { OfferSkills } from '@/features/offers/components/OfferSkills';
import { OfferStateBadges } from '@/features/offers/components/OfferStateBadges';
import { OfferWarnings } from '@/features/offers/components/OfferWarnings';
import { SkillHitsBadge } from '@/features/offers/components/SkillHitsBadge';
import { SectionBadges } from '@/features/sections/components/SectionBadges';
import type { SectionNames } from '@/features/sections/types/sectionNames';
import type { CvMatch } from '@/features/offers/types/fit';
import type { CategoryLink, CvNames, LabelNames, OfferPickHandler, SourceNames } from '@/features/offers/types/ui';
import type { Offer } from '@/features/offers/types/offer';
import type { OfferAction } from '@/features/offers/types/actions';
import { t } from '@/shared/translations/translate';

interface Props {
	offer: Offer;
	isNew: boolean;
	selected: boolean;
	/** highlighted with the keyboard shortcuts (j / k) */
	active: boolean;
	showProfileName: boolean;
	sourceNames: SourceNames;
	voiNames: LabelNames;
	contractNames: LabelNames;
	cvNames: CvNames;
	/** the user's sections: id -> name */
	sectionNames: SectionNames;
	/** job category / subcategory key -> label */
	categoryNames: LabelNames;
	categoryLink: CategoryLink;
	/** where the driving distance is measured from, e.g. "Jędrzejów" */
	homeName: string;
	onPick: OfferPickHandler;
	onAction: (offer: Offer, act: OfferAction) => void;
	onApply: (offer: Offer, cv: CvMatch) => void;
}

const isApplied = (o: Offer) => o.status === 'applied';

/** A single offer: <article> inside a list item (<li> in OfferList). */
export const OfferItem = memo(function OfferItem(p: Props) {
	const { offer: o, isNew, selected } = p;
	const dead = o.alive === 'dead';
	const voi = o.voivodeships.map(v => p.voiNames[v] ?? v);
	const act = (a: OfferAction) => () => p.onAction(o, a);
	const titleId = `offer-${o.uid}-title`;
	const showFollowup = isApplied(o);
	const hasCompanyAndLocation = !!o.company && !!o.location;

	return (
		<li data-uid={o.uid}>
			<article
				aria-labelledby={titleId}
				// j / k move the focus here; the ring below shows it
				tabIndex={-1}
				className={cn(
					'relative grid grid-cols-[auto_1fr] gap-x-3.5 outline-none gap-y-1.5 rounded-xl border bg-card py-3.5 pr-4 pl-3 shadow-xs md:grid-cols-[auto_1fr_auto]',
					selected && 'border-primary bg-accent/40',
					p.active && 'ring-2 ring-primary/60',
					// dimmed, but muted text stays at 4.98:1 (WCAG AA)
					(['rejected', 'hidden', 'expired'].includes(o.status) || dead) && 'opacity-85',
				)}>
				<Checkbox
					className='mt-1'
					checked={selected}
					aria-label={t('Select offer')}
					onClick={e => {
						e.preventDefault();
						p.onPick(o.uid, !selected, e.shiftKey);
					}}
				/>

				<header className='min-w-0'>
					<h3 id={titleId} className='text-base font-semibold tracking-tight'>
						<a
							className='hover:underline hover:underline-offset-3 visited:text-muted-foreground'
							href={o.url}
							target='_blank'
							rel='noopener noreferrer'>
							{o.title}
						</a>
					</h3>
					<p className='flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground'>
						{o.company && <span className='text-foreground'>{o.company}</span>}
						{hasCompanyAndLocation && <span aria-hidden='true'>·</span>}
						{o.location && (
							<span className='max-w-[520px] truncate' title={o.location}>
								{o.location}
							</span>
						)}
						{voi.length > 0 && (
							<span className='text-xs' title={t('Region')}>
								({voi.join(', ')})
							</span>
						)}
					</p>
					<OfferCategory offer={o} names={p.categoryNames} linkTo={p.categoryLink} />
					<ul className='fact-line mt-1' aria-label={t('About the job')}>
						<OfferJobBadges offer={o} contractNames={p.contractNames} homeName={p.homeName} />
					</ul>
					<ul className='mt-2 flex flex-wrap items-center gap-1' aria-label={t('Offer details')}>
						<OfferStateBadges offer={o} isNew={isNew} sourceNames={p.sourceNames} cvNames={p.cvNames} />
						<SectionBadges offer={o} names={p.sectionNames} />
						<SkillHitsBadge offer={o} />
						<OfferWarnings offer={o} />
					</ul>
					<OfferSkills offer={o} />
				</header>

				<OfferAside offer={o} showProfileName={p.showProfileName} />

				{showFollowup && <FollowupMenu act={act} />}
				{o.note && (
					<p
						className='col-start-2 -col-end-1 rounded-md bg-muted px-2.5 py-1.5 text-sm whitespace-pre-wrap'
						aria-label={t('Note')}>
						{o.note}
					</p>
				)}
				<OfferActions offer={o} act={act} onApply={p.onApply} />
			</article>
		</li>
	);
});
