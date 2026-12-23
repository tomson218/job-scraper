import { Languages } from 'lucide-react';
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
	return t('The offer page has not been read yet. The level appears after the "still online" check');
}

/** Required English from the offer page as plain text in the facts line: "English B1/B2", "English C1/C2"… or "English: not stated". */
export function EnglishBadge({ english }: { english: Offer['english'] }) {
	const label = isStated(english) ? t('English {level}', { level: LEVEL_LABEL[english] }) : t('English: not stated');
	const title = badgeTitle(english);
	const stated = isStated(english);
	const advanced = isAdvanced(english);
	return (
		<span
			className={cn(
				'inline-flex items-center gap-1 [&_svg]:size-3.5',
				stated && 'text-foreground',
				advanced && 'text-warn',
			)}
			title={title}>
			<Languages /> {label}
		</span>
	);
}
