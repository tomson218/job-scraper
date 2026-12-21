import { useState } from 'react';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { t } from '@/shared/translations/translate';

const toList = (s: string) =>
	s
		.split(',')
		.map(x => x.trim())
		.filter(Boolean);

/** Word list as comma-separated text (edited locally, saved when the field loses focus). */
export function RuleListInput({
	label,
	value,
	onChange,
}: {
	label: string;
	value?: string[];
	onChange: (v: string[]) => void;
}) {
	const [text, setText] = useState((value ?? []).join(', '));
	return (
		<Label className='font-normal leading-normal flex items-center gap-2 text-sm'>
			{label}
			<Input
				className='h-8 w-56'
				placeholder={t('e.g. analityk, data')}
				value={text}
				onChange={e => setText(e.target.value)}
				onBlur={() => onChange(toList(text))}
			/>
		</Label>
	);
}
