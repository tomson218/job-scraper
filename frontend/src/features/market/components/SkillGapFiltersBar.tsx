import type { TextKey } from '@/shared/translations/dictionary';
import { CategoryPicker } from '@/shared/components/CategoryPicker';
import { CheckField } from '@/shared/components/CheckField';
import type { CategoryNode } from '@/shared/common/categories';
import { Field } from '@/shared/components/FormParts';
import { OptionSelect } from '@/shared/components/OptionSelect';
import type { LabeledKey } from '@/features/meta/types/meta';
import type { SkillGapFilters } from '@/features/market/types/skillGaps';
import { t } from '@/shared/translations/translate';

interface Props {
	filters: SkillGapFilters;
	onChange: (patch: Partial<SkillGapFilters>) => void;
	onlyMissing: boolean;
	onOnlyMissingChange: (v: boolean) => void;
	/** [id, name] of the CV profiles */
	profiles: LabeledKey[];
	keywords: string[];
	/** the job categories with subcategories (GET /api/meta) */
	categories: CategoryNode[];
}

const PERIODS: [number, TextKey][] = [
	[7, 'last 7 days'],
	[30, 'last 30 days'],
	[90, 'last 90 days'],
	[0, 'all'],
];

/** Report filters: role (job categories), CV profile, period, phrase, "only missing from the CV". */
export function SkillGapFiltersBar({
	filters: f,
	onChange,
	onlyMissing,
	onOnlyMissingChange,
	profiles,
	keywords,
	categories,
}: Props) {
	const cvOptions = [
		{ value: '', label: t('all profiles') },
		...profiles.map(([id, name]) => ({ value: id, label: name })),
	];
	const periodOptions = PERIODS.map(([days, label]) => ({ value: String(days), label: t(label) }));
	const keywordOptions = [{ value: '', label: t('all phrases') }, ...keywords.map(k => ({ value: k, label: k }))];

	return (
		<fieldset className='field-row'>
			<Field label={t('Role')}>
				<CategoryPicker
					tree={categories}
					chosen={f.categories}
					onChange={chosen => onChange({ categories: chosen })}
					name={t('Role')}
					className='h-9 min-w-44 text-sm'
				/>
			</Field>
			<Field label={t('Compare with CV')}>
				<OptionSelect
					label={t('Compare with CV')}
					value={f.cv}
					options={cvOptions}
					onChange={cv => onChange({ cv })}
				/>
			</Field>
			<Field label={t('Offers from')}>
				<OptionSelect
					label={t('Offers from')}
					value={String(f.days)}
					options={periodOptions}
					onChange={days => onChange({ days: Number(days) })}
				/>
			</Field>
			<Field label={t('Phrase')}>
				<OptionSelect
					label={t('Phrase')}
					value={f.keyword}
					options={keywordOptions}
					onChange={keyword => onChange({ keyword })}
				/>
			</Field>
			<CheckField
				className='h-9'
				label={t('Only missing from CV')}
				checked={onlyMissing}
				onChange={onOnlyMissingChange}
			/>
		</fieldset>
	);
}
