import { Languages } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { cn } from '@/shared/lib/utils';
import type { Offer } from '@/features/offers/types/offer';
import { t } from '@/shared/translations/translate';

const LEVEL_LABEL = { a: 'A1/A2', b: 'B1/B2', c: 'C1/C2' } as const;

const isRead = (english: Offer['english']) => english != null;
const isStated = (english: Offer['english']): english is keyof typeof LEVEL_LABEL => !!english;
const isAdvanced = (english: Offer['english']) => english === 'c';

function badgeTitle(english: Offer['english']): string {
	if (isStated(english)) return t('The offer requires English at level {level}', { level: LEVEL_LABEL[english] });
	if (isRead(english)) return t('The offer does not state the required English level');
	return t('The offer page has not been read yet – the level appears after the "still online" check');
}

/** Required English from the offer page: "ang. B1/B2", "ang. C1/C2"… or "EN no info". */
export function EnglishBadge({ english }: { english: Offer['english'] }) {
	const label = isStated(english) ? `EN ${LEVEL_LABEL[english]}` : t('EN no info');
	const title = badgeTitle(english);
	const stated = isStated(english);
	const advanced = isAdvanced(english);
	return (
		<Badge
			variant='outline'
			className={cn(
				'h-5 rounded-md px-1.5 text-[11.5px] font-normal',
				!stated && 'text-muted-foreground',
				advanced && 'border-warn text-warn',
			)}
			title={title}>
			<Languages /> {label}
		</Badge>
	);
}
