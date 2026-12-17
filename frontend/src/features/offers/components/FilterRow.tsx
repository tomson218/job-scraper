import type { ReactNode } from 'react';
import { ChipRow } from '@/shared/components/ChipRow';
import { cn } from '@/shared/lib/utils';

/**
 * A filter group: <fieldset> named by its legend. Below md the controls wrap under the legend (a long group shows two
 * lines and "+N more", unless `collapse={false}` – for rows of controls that must stay in sight, like sorting); from md
 * up they wrap after it. `legendOnDesktop={false}` shows the legend only on small screens (from md up it is
 * read by screen readers only).
 */
export function FilterRow({
	children,
	legend,
	legendOnDesktop = true,
	collapse = true,
}: {
	children: ReactNode;
	legend: string;
	legendOnDesktop?: boolean;
	collapse?: boolean;
}) {
	return (
		<fieldset className='m-0 min-w-0 border-0 p-0 md:flex md:flex-wrap md:items-center md:gap-2'>
			<legend
				className={cn(
					'mb-1.5 p-0 text-xs font-semibold text-muted-foreground md:float-left md:mr-2 md:mb-0 md:text-sm md:text-foreground',
					!legendOnDesktop && 'md:sr-only',
				)}>
				{legend}
			</legend>
			<ChipRow className='md:contents' rowClassName='md:contents' lines={collapse ? 2 : Infinity}>
				{children}
			</ChipRow>
		</fieldset>
	);
}
