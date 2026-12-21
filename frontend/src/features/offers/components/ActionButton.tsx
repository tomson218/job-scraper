import type { ReactNode } from 'react';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';

/** A toggle button of an offer: a quiet icon (or icon + text) that only shows a fill when pressed – the filled "Apply"
 * button stays the one that leads the row. */
export function ActionButton({
	on,
	label,
	onClick,
	wide,
	className,
	children,
}: {
	on: boolean;
	label: string;
	onClick: () => void;
	wide?: boolean;
	className?: string;
	children: ReactNode;
}) {
	return (
		<Button
			variant='ghost'
			size={wide ? 'sm' : 'icon-sm'}
			title={label}
			aria-label={label}
			aria-pressed={on}
			onClick={onClick}
			className={cn('text-muted-foreground', on && 'bg-accent text-primary', className)}>
			{children}
		</Button>
	);
}
