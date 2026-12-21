import { Repeat } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { cn } from '@/shared/lib/utils';
import { dateTime } from '@/shared/lib/format';
import { chip } from '@/features/offers/common/chip';
import type { Repost } from '@/features/offers/types/repost';

import type { TextKey } from '@/shared/translations/dictionary';
import { t } from '@/shared/translations/translate';

const TEXT: Record<Repost['kind'], TextKey> = {
	applied: 'You applied to this before',
	rejected: 'You rejected this before',
	hidden: 'You hid this before',
	reposted: 'Reposted ad',
};

const KIND_CLASS: Record<Repost['kind'], string> = {
	applied: 'border-warn bg-warn/15 text-warn',
	rejected: 'border-destructive text-destructive',
	hidden: 'text-muted-foreground',
	reposted: 'text-muted-foreground',
};

/** Marks an ad seen before under another link; clicking opens the earlier one. */
export function RepostBadge({ repost, sourceName }: { repost: Repost; sourceName: string }) {
	const title = t('Open the earlier ad: {source}, found {when}', {
		source: sourceName,
		when: dateTime(repost.first_seen),
	});
	return (
		<Badge variant='outline' className={cn(chip, 'font-semibold', KIND_CLASS[repost.kind])} asChild>
			<a href={repost.url} target='_blank' rel='noopener noreferrer' title={title}>
				<Repeat /> {t(TEXT[repost.kind])}
			</a>
		</Badge>
	);
}
