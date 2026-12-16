import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';

/**
 * A filter group: <fieldset> named by its legend. Below md the controls are a swipeable carousel under the legend;
 * from md up they wrap after it. `legendOnDesktop={false}` shows the legend only on small screens (from md up it is
 * read by screen readers only).
 */
export function FilterRow({
	children,
	legend,
	legendOnDesktop = true,
}: {
	children: ReactNode;
	legend: string;
	legendOnDesktop?: boolean;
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
			<span className='carousel md:contents'>{children}</span>
		</fieldset>
	);
}
