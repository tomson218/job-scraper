import { Link } from 'react-router';
import { Tags } from 'lucide-react';
import { OTHER } from '@/shared/common/categories';
import type { CategoryLink, LabelNames } from '@/features/offers/types/ui';
import type { Offer } from '@/features/offers/types/offer';
import { t } from '@/shared/translations/translate';

interface Props {
	offer: Offer;
	/** category / subcategory key -> "Backend › Python" */
	names: LabelNames;
	/** the list of the related offers (same tab and filters, only this category) */
	linkTo: CategoryLink;
}

/** The offer's job category, e.g. "Backend › Python" – a link that lists the related offers. */
export function OfferCategory({ offer: o, names, linkTo }: Props) {
	const key = o.subcategory || o.category;
	const name = key && names[key];
	if (!name || key === OTHER) return null;
	return (
		<Link
			to={{ search: linkTo(key) }}
			className='inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:underline'
			title={t('Show the offers of this category')}
			aria-label={t('Category: {name}. Show related offers', { name })}>
			<Tags className='size-3.5' aria-hidden='true' />
			{name}
		</Link>
	);
}
