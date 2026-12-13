import type { TextKey } from '@/shared/i18n/dictionary';
import { CheckField } from '@/shared/components/CheckField';
import { Field } from '@/shared/components/FormParts';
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

const selectClass = 'h-9 rounded-md border bg-background px-2 text-sm';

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
	return (
		<fieldset className='field-row'>
			<Field label={t('Role')}>
				<select className={selectClass} value={f.group} onChange={e => onChange({ group: e.target.value })}>
					<option value=''>{t('all offers')}</option>
					{groups.map(g => (
						<option key={g} value={g}>
							{g}
						</option>
					))}
				</select>
			</Field>
			<Field label={t('Compare with CV')}>
				<select className={selectClass} value={f.cv} onChange={e => onChange({ cv: e.target.value })}>
					<option value=''>{t('all profiles')}</option>
					{profiles.map(([id, name]) => (
						<option key={id} value={id}>
							{name}
						</option>
					))}
				</select>
			</Field>
			<Field label={t('Offers from')}>
				<select
					className={selectClass}
					value={f.days}
					onChange={e => onChange({ days: Number(e.target.value) })}>
					{PERIODS.map(([days, label]) => (
						<option key={days} value={days}>
							{t(label)}
						</option>
					))}
				</select>
			</Field>
			<Field label={t('Phrase')}>
				<select className={selectClass} value={f.keyword} onChange={e => onChange({ keyword: e.target.value })}>
					<option value=''>{t('all phrases')}</option>
					{keywords.map(k => (
						<option key={k} value={k}>
							{k}
						</option>
					))}
				</select>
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
