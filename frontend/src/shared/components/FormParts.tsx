import type { ReactNode } from 'react';
import { Separator } from '@/shared/components/ui/separator';
import { Switch } from '@/shared/components/ui/switch';
import { cn } from '@/shared/lib/utils';

/** Settings section with a heading and a separator. */
export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
	return (
		<section className='grid gap-3'>
			<Separator />
			<h3 className='text-sm font-semibold'>
				{title} {hint && <small className='text-sm font-normal text-muted-foreground'>– {hint}</small>}
			</h3>
			{children}
		</section>
	);
}

/** Form field: a <label> wrapping the name, hint and control (association without an id). */
export function Field({
	label,
	hint,
	children,
	className,
}: {
	label: string;
	hint?: ReactNode;
	children: ReactNode;
	className?: string;
}) {
	return (
		<label className={cn('grid content-start gap-1.5 text-sm', className)}>
			<span className='font-semibold'>{label}</span>
			{hint && <small className='text-xs text-muted-foreground'>{hint}</small>}
			{children}
		</label>
	);
}

/** Switch with a label. */
export function SwitchRow({
	label,
	checked,
	onChange,
}: {
	label: string;
	checked: boolean;
	onChange: (v: boolean) => void;
}) {
	return (
		<label className='flex items-center gap-2.5 text-sm'>
			<Switch checked={checked} onCheckedChange={onChange} /> {label}
		</label>
	);
}
