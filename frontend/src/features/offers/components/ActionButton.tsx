import type { ReactNode } from 'react';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';

/** A toggle button of an offer: icon (or icon + text) with a pressed state. */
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
			variant='outline'
			size={wide ? 'sm' : 'icon-sm'}
			title={label}
			aria-label={label}
			aria-pressed={on}
			onClick={onClick}
			className={cn(on && 'border-primary bg-accent', className)}>
			{children}
		</Button>
	);
}
