import type { ReactNode } from 'react';

/** One group of conditions of a rule. */
export function RuleRow({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
	return (
		<fieldset className='relative flex min-h-8 flex-wrap items-center gap-1.5 sm:pl-32'>
			<legend className='mb-1 text-sm font-semibold sm:absolute sm:top-1 sm:left-0 sm:mb-0 sm:w-30'>
				{label}
				{hint && <small className='block text-xs font-normal text-muted-foreground'>{hint}</small>}
			</legend>
			{children}
		</fieldset>
	);
}
