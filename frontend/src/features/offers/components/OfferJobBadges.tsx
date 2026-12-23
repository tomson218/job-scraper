import type { ReactNode } from 'react';
import { Car } from 'lucide-react';
import { cn } from '@/shared/lib/utils';
import { EnglishBadge } from '@/features/offers/components/EnglishBadge';
import { EMPLOYMENT_BADGE, LEVEL_BADGE } from '@/features/offers/lib/format';
import { formatTravel, yearsText } from '@/features/offers/lib/offerTexts';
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
const isHybrid = (o: Offer) => o.work_mode === 'hybrid';
const isAbroad = (o: Offer) => !!o.abroad;
const isYearsKnown = (o: Offer) => o.req_years != null;
const isUop = (contract: string) => contract === 'uop';

const LEVEL_TONE: Partial<Record<NonNullable<Offer['level']>, string>> = {
	junior: 'font-semibold text-foreground',
	senior: 'text-warn',
};

/** One fact of the job: plain text in the `fact-line` list (the dots between facts come from the list's CSS). */
function Fact({ children, className, title }: { children: ReactNode; className?: string; title?: string }) {
	return (
		<li className={cn('inline-flex items-center gap-1 [&_svg]:size-3.5', className)} title={title}>
			{children}
		</li>
	);
}

/**
 * The facts of the job as one quiet line of text – contract, working time, level, work mode, commute, experience,
 * English. Only what needs attention gets colour (a UoP contract, a junior / senior level, C1/C2 English).
 */
export function OfferJobBadges({ offer: o, contractNames, homeName }: Props) {
	const showTravel = hasTravel(o);
	const travelText = formatTravel(o);
	const travelTitle = t('Drive from {from} to: {to}', { from: homeName, to: o.travel_place ?? '' });
	const showYears = isYearsKnown(o);
	return (
		<>
			{o.contracts.map(c => (
				<Fact key={c} className={cn(isUop(c) && 'font-semibold text-foreground')}>
					{tl(contractNames[c] ?? c)}
				</Fact>
			))}
			{o.employment.map(e => (
				<Fact key={e}>{tl(EMPLOYMENT_BADGE[e] ?? e)}</Fact>
			))}
			{o.level && <Fact className={LEVEL_TONE[o.level]}>{t(LEVEL_BADGE[o.level])}</Fact>}
			{!!o.remote && <Fact>{t('Remote')}</Fact>}
			{isHybrid(o) && <Fact>{t('Hybrid')}</Fact>}
			{isAbroad(o) && <Fact title={t('Located only abroad')}>{t('abroad')}</Fact>}
			{showTravel && (
				<Fact title={travelTitle}>
					<Car /> {travelText}
				</Fact>
			)}
			{showYears && <Fact>{yearsText(o)}</Fact>}
			<Fact>
				<EnglishBadge english={o.english} />
			</Fact>
		</>
	);
}
