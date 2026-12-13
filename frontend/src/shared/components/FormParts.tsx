import type { ReactNode } from 'react';
import { Separator } from '@/shared/components/ui/separator';
import { Switch } from '@/shared/components/ui/switch';
import { cn } from '@/shared/lib/utils';
import { Label } from '@/shared/components/ui/label';

/** Settings section with a heading and a separator. */
export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
	return (
		<section className='stack-md'>
			<Separator />
			<h3 className='text-sm font-semibold'>
				{title} {hint && <small className='text-sm font-normal text-muted-foreground'>– {hint}</small>}
			</h3>
			{children}
		</section>
	);
}

/** Form field: a label wrapping the name, hint and control (association without an id). */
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
		<Label className={cn('font-normal leading-normal grid content-start gap-1.5 text-sm', className)}>
			<span className='font-semibold'>{label}</span>
			{hint && <small className='text-hint'>{hint}</small>}
			{children}
		</Label>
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
		<Label className='font-normal leading-normal flex items-center gap-2.5 text-sm'>
			<Switch checked={checked} onCheckedChange={onChange} /> {label}
		</Label>
	);
}
