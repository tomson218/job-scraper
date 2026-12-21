import { ListChecks } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { cn } from '@/shared/lib/utils';
import { chip } from '@/features/offers/common/chip';
import { BadgeItem } from '@/features/offers/components/BadgeItem';
import type { Offer } from '@/features/offers/types/offer';
import { t } from '@/shared/translations/translate';

const hasHits = (o: Offer) => (o.skill_hits ?? []).length > 0;

/** With the skills filter on: which of the chosen skills the offer asks for. */
export function SkillHitsBadge({ offer: o }: { offer: Offer }) {
	if (!hasHits(o)) return null;
	const hits = o.skill_hits ?? [];
	return (
		<BadgeItem>
			<Badge
				variant='outline'
				className={cn(chip, 'border-primary text-primary')}
				title={t('Chosen skills this offer asks for')}>
				<ListChecks /> {hits.join(', ')}
			</Badge>
		</BadgeItem>
	);
}
