import { Badge } from '@/shared/components/ui/badge';
import { cn } from '@/shared/lib/utils';
import { chip } from '@/features/offers/common/chip';
import { BadgeItem } from '@/features/offers/components/BadgeItem';
import { isContractTag } from '@/features/offers/lib/format';
import { splitList } from '@/shared/lib/format';
import type { Offer } from '@/features/offers/types/offer';
import { t } from '@/shared/translations/translate';

const MAX_TAGS = 6;

const isPhrase = (tag: string, phrases: string[]) => phrases.includes(tag.toLowerCase());

/** The job's technologies in their own quiet row: my search phrases first, then up to 6 tags of the job board
 * (without contract tags and phrases already shown). Nothing when the offer names none. */
export function OfferSkills({ offer: o }: { offer: Offer }) {
	// a phrase the title already says ("Data Analyst" in "Data Analyst – Power BI") is not repeated as a chip
	const title = o.title.toLowerCase();
	const kws = splitList(o.keywords).filter(k => !title.includes(k.toLowerCase()));
	const kwLower = kws.map(k => k.toLowerCase());
	const tags = splitList(o.tags)
		.filter(tag => !isContractTag(tag) && !isPhrase(tag, kwLower))
		.slice(0, MAX_TAGS);
	const hasSkills = kws.length + tags.length > 0;
	if (!hasSkills) return null;
	return (
		<ul className='mt-2 flex flex-wrap items-center gap-1' aria-label={t('Technologies')}>
			{kws.map(k => (
				<BadgeItem key={'k' + k}>
					<Badge variant='secondary' className={cn(chip, 'font-medium')}>
						{k}
					</Badge>
				</BadgeItem>
			))}
			{tags.map(tag => (
				<BadgeItem key={'t' + tag}>
					<Badge variant='outline' className={cn(chip, 'border-transparent text-muted-foreground')}>
						{tag}
					</Badge>
				</BadgeItem>
			))}
		</ul>
	);
}
