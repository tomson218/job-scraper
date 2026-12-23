import type { ReactNode } from 'react';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';

/** A toggle button of an offer: a quiet icon that only shows a fill when pressed – the filled "Apply" button stays the
 * one that leads the row. 36 px on a phone, so a thumb hits the right one and the row still fits. */
export function ActionButton({
	on,
	label,
	onClick,
	className,
	children,
}: {
	on: boolean;
	label: string;
	onClick: () => void;
	className?: string;
	children: ReactNode;
}) {
	return (
		<Button
			variant='ghost'
			size='icon-sm'
			title={label}
			aria-label={label}
			aria-pressed={on}
			onClick={onClick}
			className={cn('text-muted-foreground max-md:size-9', on && 'bg-accent text-primary', className)}>
			{children}
		</Button>
	);
}
