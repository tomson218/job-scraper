import { ExternalLink, EyeOff, Search, Star, ThumbsUp, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { ActionButton } from '@/features/offers/components/ActionButton';
import { ApplyWithCv } from '@/features/offers/components/ApplyWithCv';
import { OfferMoreMenu } from '@/features/offers/components/OfferMoreMenu';
import type { OfferAction } from '@/features/offers/types/actions';
import type { CvMatch } from '@/features/offers/types/fit';
import type { Offer } from '@/features/offers/types/offer';
import { t } from '@/shared/translations/translate';

interface Props {
	offer: Offer;
	act: (action: OfferAction) => () => void;
	onApply: (offer: Offer, cv: CvMatch) => void;
}

const hasCompany = (o: Offer) => !!o.company;
const hasEmployerUrl = (o: Offer) => !!o.company_url;
/** An offer that has ended – nothing to apply to any more. */
const isOver = (o: Offer) => o.status === 'expired' || o.alive === 'dead';

/** Search engine: the offer on the employer’s careers site (when the job board gave no link). */
const employerSearchUrl = (o: Offer) =>
	'https://www.google.com/search?q=' + encodeURIComponent(`"${o.company ?? ''}" ${o.title} careers job`);

/**
 * Bottom row of an offer: the employer search on the left; on the right "Apply" (the one filled button, gone once the
 * offer has ended), the four quick toggles (star, interesting, reject, hide) and "More actions" for the rest.
 */
export function OfferActions({ offer: o, act, onApply }: Props) {
	const canApply = !isOver(o);
	const canSearchEmployer = hasCompany(o) && !hasEmployerUrl(o);
	return (
		<footer
			className='col-start-2 -col-end-1 mt-1 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border/60 pt-2.5'
			aria-label={t('Details and actions')}>
			<p className='mr-auto text-xs'>
				{canSearchEmployer && (
					<a
						className='inline-flex min-h-6 items-center gap-1 text-muted-foreground hover:text-foreground hover:underline'
						href={employerSearchUrl(o)}
						target='_blank'
						rel='noopener noreferrer'
						title={t('Search for this offer on the employer’s careers site')}>
						<Search className='size-3' /> {t('Search at employer')}
					</a>
				)}
			</p>
			<menu className='flex flex-wrap items-center gap-1 max-md:gap-1.5' aria-label={t('Offer actions')}>
				{canApply && hasEmployerUrl(o) && (
					<li>
						<Button variant='outline' size='sm' asChild>
							<a
								href={o.company_url ?? ''}
								target='_blank'
								rel='noopener noreferrer'
								title={t('Offer / form on the employer’s site')}>
								<ExternalLink /> {t('Apply at employer')}
							</a>
						</Button>
					</li>
				)}
				{canApply && (
					<li className='mr-1'>
						<ApplyWithCv offer={o} onApply={onApply} />
					</li>
				)}
				<li>
					<ActionButton
						on={!!o.starred}
						label={t('Starred')}
						onClick={act('star')}
						className={o.starred ? 'text-star' : ''}>
						<Star className={o.starred ? 'fill-current' : ''} />
					</ActionButton>
				</li>
				<li>
					<ActionButton on={o.status === 'interesting'} label={t('Interesting')} onClick={act('interesting')}>
						<ThumbsUp />
					</ActionButton>
				</li>
				<li>
					<ActionButton
						on={o.status === 'rejected'}
						label={t('Reject (not for me)')}
						onClick={act('rejected')}>
						<X />
					</ActionButton>
				</li>
				<li>
					<ActionButton on={o.status === 'hidden'} label={t('Hide')} onClick={act('hidden')}>
						<EyeOff />
					</ActionButton>
				</li>
				<li>
					<OfferMoreMenu offer={o} act={act} />
				</li>
			</menu>
		</footer>
	);
}
