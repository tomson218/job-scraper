import type { TextKey } from '@/shared/i18n/dictionary';
import { CheckField } from '@/shared/components/CheckField';
import { Field } from '@/shared/components/FormParts';
import { OptionSelect } from '@/shared/components/OptionSelect';
import type { LabeledKey } from '@/features/meta/types/meta';
import type { SkillGapFilters } from '@/features/market/types/skillGaps';
import { t } from '@/shared/i18n/translate';

interface Props {
	filters: SkillGapFilters;
	onChange: (patch: Partial<SkillGapFilters>) => void;
	onlyMissing: boolean;
	onOnlyMissingChange: (v: boolean) => void;
	/** [id, name] of the CV profiles */
	profiles: LabeledKey[];
	keywords: string[];
	/** job title group names (Settings → Job title groups) */
	groups: string[];
}

const PERIODS: [number, TextKey][] = [
	[7, 'last 7 days'],
	[30, 'last 30 days'],
	[90, 'last 90 days'],
	[0, 'all'],
];

/** Report filters: role (job title group), CV profile, period, phrase, "only missing from the CV". */
export function SkillGapFiltersBar({
	filters: f,
	onChange,
	onlyMissing,
	onOnlyMissingChange,
	profiles,
	keywords,
	groups,
}: Props) {
	const roleOptions = [{ value: '', label: t('all offers') }, ...groups.map(g => ({ value: g, label: g }))];
	const cvOptions = [
		{ value: '', label: t('all profiles') },
		...profiles.map(([id, name]) => ({ value: id, label: name })),
	];
	const periodOptions = PERIODS.map(([days, label]) => ({ value: String(days), label: t(label) }));
	const keywordOptions = [{ value: '', label: t('all phrases') }, ...keywords.map(k => ({ value: k, label: k }))];

	return (
		<fieldset className='field-row'>
			<Field label={t('Role')}>
				<OptionSelect
					label={t('Role')}
					value={f.group}
					options={roleOptions}
					onChange={group => onChange({ group })}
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
