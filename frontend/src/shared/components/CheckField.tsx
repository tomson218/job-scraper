import { useId, type ReactNode } from 'react';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Label } from '@/shared/components/ui/label';
import { cn } from '@/shared/lib/utils';

/** Checkbox with a label (shadcn Checkbox + Label). */
export function CheckField({
	label,
	title,
	checked,
	onChange,
	className,
}: {
	label: ReactNode;
	title?: string;
	checked: boolean;
	onChange: (v: boolean) => void;
	className?: string;
}) {
	const id = useId();
	return (
		<span className={cn('flex items-center gap-2', className)} title={title}>
			<Checkbox id={id} checked={checked} onCheckedChange={v => onChange(v === true)} />
			<Label htmlFor={id} className='font-normal'>
				{label}
			</Label>
		</span>
	);
}
