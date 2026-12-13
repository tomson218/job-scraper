import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { cn } from '@/shared/lib/utils';

/** One choice of an OptionSelect; `value: ''` is allowed (e.g. "all"). */
export interface SelectOption {
	value: string;
	label: string;
}

const EMPTY = '__empty__'; // Radix Select does not allow an empty value
const toItemValue = (value: string) => (value === '' ? EMPTY : value);
const fromItemValue = (value: string) => (value === EMPTY ? '' : value);

/** shadcn Select built from a list of options – the drop-down used instead of a native <select>. */
export function OptionSelect({
	label,
	value,
	options,
	onChange,
	className,
}: {
	/** accessible name of the trigger (also when a Field shows it) */
	label: string;
	value: string;
	options: SelectOption[];
	onChange: (value: string) => void;
	className?: string;
}) {
	return (
		<Select value={toItemValue(value)} onValueChange={v => onChange(fromItemValue(v))}>
			<SelectTrigger aria-label={label} className={cn('bg-card', className)}>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{options.map(option => (
					<SelectItem key={option.value} value={toItemValue(option.value)}>
						{option.label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}
