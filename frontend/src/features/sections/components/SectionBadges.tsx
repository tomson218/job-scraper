import { FolderOpen } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { chip } from '@/features/offers/common/chip';
import { BadgeItem } from '@/features/offers/components/BadgeItem';
import type { Offer } from '@/features/offers/types/offer';
import type { SectionNames } from '@/features/sections/types/sectionNames';
import { t } from '@/shared/translations/translate';

const isNamed = (names: SectionNames) => (id: number) => id in names;

/** The user's sections the offer is in. */
export function SectionBadges({ offer: o, names }: { offer: Offer; names: SectionNames }) {
	const ids = (o.sections ?? []).filter(isNamed(names));
	return ids.map(id => (
		<BadgeItem key={id}>
			<Badge variant='secondary' className={chip} title={t('In your section')}>
				<FolderOpen /> {names[id]}
			</Badge>
		</BadgeItem>
	));
}
