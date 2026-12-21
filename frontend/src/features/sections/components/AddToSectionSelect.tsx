import { FolderPlus } from 'lucide-react';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectSeparator,
	SelectTrigger,
	SelectValue,
} from '@/shared/components/ui/select';
import type { Section } from '@/features/sections/types/section';
import { t } from '@/shared/translations/translate';

/** The "+ New section…" item (Radix Select needs a non-empty string value). */
const NEW = 'new';

interface Props {
	sections: Section[];
	disabled: boolean;
	/** a section was picked */
	onAdd: (sectionId: Section['id']) => void;
	/** "+ New section…" */
	onNew: () => void;
}

/** Puts the selected offers into one of your sections, or a new one – one pick, no extra button. */
export function AddToSectionSelect({ sections, disabled, onAdd, onNew }: Props) {
	const hasSections = sections.length > 0;
	const handleChange = (value: string) => {
		if (value === NEW) return onNew();
		onAdd(Number(value));
	};

	return (
		<Select value='' onValueChange={handleChange} disabled={disabled}>
			<SelectTrigger size='sm' aria-label={t('Add to section')} className='min-w-40'>
				<FolderPlus className='text-muted-foreground' />
				<SelectValue placeholder={t('Add to section…')} />
			</SelectTrigger>
			<SelectContent>
				{sections.map(s => (
					<SelectItem key={s.id} value={String(s.id)}>
						{s.name}
					</SelectItem>
				))}
				{hasSections && <SelectSeparator />}
				<SelectItem value={NEW}>{t('+ New section…')}</SelectItem>
			</SelectContent>
		</Select>
	);
}
