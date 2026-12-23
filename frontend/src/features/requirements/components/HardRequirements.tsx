import type { ChangeEvent } from 'react';
import { CheckField } from '@/shared/components/CheckField';
import { Field, Section } from '@/shared/components/FormParts';
import { Input } from '@/shared/components/ui/input';
import { Textarea } from '@/shared/components/ui/textarea';
import type { TextKey } from '@/shared/translations/dictionary';
import { label as tl, t } from '@/shared/translations/translate';
import { toggle } from '@/shared/common/toggle';
import type { LabeledKey } from '@/features/meta/types/meta';
import type { RequirementsDraft } from '@/features/requirements/types/draft';
import type { AcceptedWorkMode } from '@/features/requirements/types/requirements';

interface Props {
	draft: RequirementsDraft;
	/** contract types from /api/meta: [key, label] */
	contractOptions: LabeledKey[];
	onChange: (patch: Partial<RequirementsDraft>) => void;
}

const WORK_MODES: [AcceptedWorkMode, TextKey][] = [
	['remote', 'Remote'],
	['hybrid', 'Hybrid'],
	['office', 'On-site'],
];

/** Deal-breakers – offers that clearly break one get a ⚠ badge in the list (never rejected automatically). */
export function HardRequirements({ draft: d, contractOptions, onChange }: Props) {
	const amount = (key: 'min_salary_uop' | 'min_salary_b2b' | 'max_km' | 'max_minutes') => ({
		inputMode: 'numeric' as const,
		className: 'w-40',
		value: d[key],
		onChange: (e: ChangeEvent<HTMLInputElement>) => onChange({ [key]: e.target.value }),
	});

	return (
		<Section title={t('Hard requirements')} hint={t('offers that clearly break them get a ⚠ badge in the list')}>
			<fieldset className='field-row'>
				<Field label={t('Minimum on employment contract (UoP)')} hint={t('PLN gross / month')}>
					<Input placeholder={t('e.g. 8000')} {...amount('min_salary_uop')} />
				</Field>
				<Field label={t('Minimum on B2B')} hint={t('PLN net / month (invoice)')}>
					<Input placeholder={t('e.g. 12000')} {...amount('min_salary_b2b')} />
				</Field>
				<Field label={t('Max commute')} hint={t('km by car from home')}>
					<Input placeholder={t('e.g. 60')} {...amount('max_km')} />
				</Field>
				<Field label={t('Max commute time')} hint={t('minutes')}>
					<Input placeholder={t('e.g. 45')} {...amount('max_minutes')} />
				</Field>
			</fieldset>
			<fieldset className='stack-sm'>
				<legend className='text-sm font-semibold'>{t('Accepted contracts')}</legend>
				<small className='text-hint'>{t('nothing selected = any contract')}</small>
				<fieldset className='field-row items-stretch'>
					{contractOptions.map(([key, label]) => (
						<CheckField
							key={key}
							label={tl(label)}
							checked={d.contracts.includes(key)}
							onChange={() => onChange({ contracts: toggle(d.contracts, key) })}
						/>
					))}
				</fieldset>
			</fieldset>
			<fieldset className='stack-sm'>
				<legend className='text-sm font-semibold'>{t('Accepted work mode')}</legend>
				<small className='text-hint'>{t('nothing selected = any mode')}</small>
				<fieldset className='field-row items-stretch'>
					{WORK_MODES.map(([key, label]) => (
						<CheckField
							key={key}
							label={t(label)}
							checked={d.work_modes.includes(key)}
							onChange={() => onChange({ work_modes: toggle(d.work_modes, key) })}
						/>
					))}
				</fieldset>
			</fieldset>
			<Field label={t('Technologies I avoid')} hint={t('one per line or comma-separated, e.g. PHP, WordPress')}>
				<Textarea
					rows={2}
					className='max-w-xl'
					value={d.avoid_skills}
					onChange={e => onChange({ avoid_skills: e.target.value })}
				/>
			</Field>
		</Section>
	);
}
