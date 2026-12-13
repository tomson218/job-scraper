import type { ReactNode } from 'react';
import { Toggle } from '@/shared/components/ui/toggle';

export function RuleChip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
	return (
		<Toggle
			size='sm'
			variant='outline'
			pressed={on}
			onPressedChange={onClick}
			className='h-7 rounded-full px-2.5 text-xs data-[state=on]:border-primary data-[state=on]:bg-accent data-[state=on]:font-semibold'>
			{children}
		</Toggle>
	);
}
