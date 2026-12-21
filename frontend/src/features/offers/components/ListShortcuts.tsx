import { useId, useState } from 'react';
import { Bookmark, ChevronDown } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { CategoryBar } from '@/features/offers/components/CategoryBar';
import { SavedViews } from '@/features/offers/components/SavedViews';
import { SectionBar } from '@/features/sections/components/SectionBar';
import { countActiveShortcuts } from '@/features/offers/filters/model';
import type { Filters } from '@/features/offers/types/filters';
import type { FiltersUpdate } from '@/features/offers/types/ui';
import { t } from '@/shared/translations/translate';

/**
 * Saved views, job categories and "My sections". From md up they sit above the filters; on a phone they fold behind
 * one button (like the filters), so the first screen shows offers instead of three bars.
 */
export function ListShortcuts({ filters, update }: { filters: Filters; update: FiltersUpdate }) {
	const [isOpen, setOpen] = useState(false);
	const panelId = useId();
	const activeCount = countActiveShortcuts(filters);
	const hasActive = activeCount > 0;

	return (
		<>
			<Button
				variant='outline'
				className='mt-2 bg-card md:hidden'
				aria-expanded={isOpen}
				aria-controls={panelId}
				onClick={() => setOpen(!isOpen)}>
				<Bookmark /> {t('Views, categories, sections')}
				{hasActive && (
					<output className='rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums'>
						{activeCount}
					</output>
				)}
				<ChevronDown className={cn('ml-auto transition-transform', isOpen && 'rotate-180')} />
			</Button>
			<section
				id={panelId}
				aria-label={t('Views, categories, sections')}
				className={cn('grid min-w-0', !isOpen && 'max-md:hidden')}>
				<SavedViews filters={filters} />
				<CategoryBar filters={filters} update={update} />
				<SectionBar filters={filters} update={update} />
			</section>
		</>
	);
}
