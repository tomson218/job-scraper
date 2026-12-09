import { useState } from 'react';
import type { ComponentProps } from 'react';
import { Textarea } from '@/shared/components/ui/textarea';
import { lines } from '@/shared/lib/format';
import type { CvProfile } from '@/features/cv/types/cvProfile';
import { Label } from '@/shared/components/ui/label';

/** Textarea editing a list – keeps the raw text so commas/new lines do not vanish while typing. */
type ListValue = CvProfile['roles'] | CvProfile['skills'];

export function ListArea({
	label,
	rows,
	value,
	onChange,
}: {
	label: string;
	rows: ComponentProps<'textarea'>['rows'];
	value: ListValue;
	onChange: (v: ListValue) => void;
}) {
	const [text, setText] = useState<string>(value.join('\n')); // raw textarea text
	const [synced, setSynced] = useState<ListValue>(value);
	if (value !== synced && lines(text, true).join('\n') !== value.join('\n')) {
		// external change (e.g. "Add found skills", file upload)
		setSynced(value);
		setText(value.join('\n'));
	}
	return (
		<Label className='font-normal leading-normal grid gap-1 text-xs text-muted-foreground'>
			{label}
			<Textarea
				rows={rows}
				spellCheck={false}
				className='code-field min-h-0 text-foreground'
				value={text}
				onChange={e => {
					setText(e.target.value);
					const v = lines(e.target.value, true);
					setSynced(v);
					onChange(v);
				}}
			/>
		</Label>
	);
}
