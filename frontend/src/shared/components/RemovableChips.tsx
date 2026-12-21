import { X } from 'lucide-react';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import { t } from '@/shared/translations/translate';

export interface Chip {
	key: string;
	label: string;
}

interface Props {
	items: Chip[];
	/** the list's accessible name, e.g. "Chosen categories" */
	label: string;
	onRemove: (key: string) => void;
}

/** Chosen values as small chips, each with an ✕ that removes it. */
export function RemovableChips({ items, label, onRemove }: Props) {
	return (
		<ul className='flex flex-wrap gap-1' aria-label={label}>
			{items.map(item => (
				<li key={item.key}>
					<Badge variant='secondary' className='gap-0.5 pr-0.5 text-xs font-normal'>
						{item.label}
						<Button
							type='button'
							variant='ghost'
							size='icon-xs'
							className='size-4'
							aria-label={t('Remove {title}', { title: item.label })}
							onClick={() => onRemove(item.key)}>
							<X />
						</Button>
					</Badge>
				</li>
			))}
		</ul>
	);
}
