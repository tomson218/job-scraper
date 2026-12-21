import type { ReactNode } from 'react';
import { Toggle } from '@/shared/components/ui/toggle';

export function FilterChip({
	on,
	onClick,
	title,
	children,
}: {
	on: boolean;
	onClick: () => void;
	title?: string;
	children: ReactNode;
}) {
	return (
		<Toggle
			size='sm'
			variant='outline'
			pressed={on}
			onPressedChange={onClick}
			title={title}
			className='h-7 rounded-full bg-card px-3 data-[state=on]:border-primary data-[state=on]:bg-accent data-[state=on]:font-semibold'>
			{children}
		</Toggle>
	);
}
