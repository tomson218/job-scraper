import type { ReactNode } from 'react';
import { ChipRow } from '@/shared/components/ChipRow';

/**
 * A filter group: <fieldset> named by its legend. Below md the controls wrap under the legend (a long group shows two
 * lines and "+N more", unless `collapse={false}` – for rows of controls that must stay in sight, like sorting). From md
 * up the legends form a column of titles on the left and the controls of every row start at the same line next to it.
 */
export function FilterRow({
	children,
	legend,
	collapse = true,
}: {
	children: ReactNode;
	legend: string;
	collapse?: boolean;
}) {
	return (
		<fieldset className='relative m-0 min-w-0 border-0 p-0 md:flex md:min-h-8 md:flex-wrap md:items-center md:gap-2 md:pl-32'>
			<legend className='mb-1.5 p-0 text-xs font-semibold text-muted-foreground md:absolute md:top-1.5 md:left-0 md:mb-0 md:w-30 md:text-sm md:font-medium md:text-foreground/80'>
				{legend}
			</legend>
			<ChipRow className='md:contents' rowClassName='md:contents' lines={collapse ? 2 : Infinity}>
				{children}
			</ChipRow>
		</fieldset>
	);
}
