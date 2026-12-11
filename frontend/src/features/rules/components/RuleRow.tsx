import type { ReactNode } from 'react';

/** One group of conditions of a rule. */
export function RuleRow({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
	return (
		<fieldset className='flex flex-wrap items-center gap-1.5'>
			<legend className='float-left mr-2 w-28 text-sm font-semibold'>
				{label}
				{hint && <small className='block text-xs font-normal text-muted-foreground'>{hint}</small>}
			</legend>
			{children}
		</fieldset>
	);
}
