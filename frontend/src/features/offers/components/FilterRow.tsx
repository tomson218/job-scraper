import type { ReactNode } from 'react';

/** A filter group: <fieldset> with a visible name (legend) or a name for screen readers only. */
export function FilterRow({
	children,
	legend,
	'aria-label': label,
}: {
	children: ReactNode;
	legend?: string;
	'aria-label'?: string;
}) {
	return (
		<fieldset className='cluster' aria-label={legend ? undefined : label}>
			{legend && <legend className='float-left mr-2 text-sm font-semibold'>{legend}</legend>}
			{children}
		</fieldset>
	);
}
