import { CategoryPicker } from '@/shared/components/CategoryPicker';
import { CheckField } from '@/shared/components/CheckField';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import { label as tl, t } from '@/shared/translations/translate';
import type { Meta } from '@/features/meta/types/meta';
import type { RuleWhen } from '@/features/settings/types/config';
import {
	ENGLISH_LEVELS,
	LEVELS,
	NOT_STATED,
	hasYearsLimit,
	isIn,
	kmFromInput,
	toggled,
	yearsFromInput,
} from '@/features/rules/lib/ruleCard';
import { RuleRow } from '@/features/rules/components/RuleRow';
import { RuleChip } from '@/features/rules/components/RuleChip';
import { RuleListInput } from '@/features/rules/components/RuleListInput';

interface Props {
	when: RuleWhen;
	meta: Meta;
	onChange: (patch: Partial<RuleWhen>) => void;
}

/** The conditions of one rule: locations (OR-ed), then the others (AND-ed), each in its own row. */
export function RuleConditions({ when: w, meta, onChange: setWhen }: Props) {
	const showYearsHint = hasYearsLimit(w);
	const yearsValue = w.max_years ?? '';
	const kmValue = w.max_km ?? '';
	const salaryValue = w.min_salary || '';

	return (
		<>
			<RuleRow label={t('Where')} hint={t('any one is enough')}>
				<CheckField
					label={t('remote from Poland')}
					checked={!!w.remote}
					onChange={remote => setWhen({ remote })}
				/>
				<CheckField label={t('my regions')} checked={!!w.my_voi} onChange={my_voi => setWhen({ my_voi })} />
				<Label className='font-normal leading-normal flex items-center gap-2 text-sm'>
					{t('commute up to')}
					<Input
						type='number'
						min={1}
						max={1000}
						className='h-8 w-20'
						placeholder='—'
						value={kmValue}
						aria-label={t('Maximum commute from home (km)')}
						onChange={e => setWhen({ max_km: kmFromInput(e.target.value) })}
					/>
					km
				</Label>
				{meta.voivodeships.map(([k, label]) => (
					<RuleChip key={k} on={isIn(w.voi, k)} onClick={() => setWhen({ voi: toggled(w.voi, k) })}>
						{tl(label)}
					</RuleChip>
				))}
			</RuleRow>

			<RuleRow label={t('Abroad')}>
				<CheckField
					label={t('remote from abroad only')}
					title={t('Remote offers that can be done only from abroad (e.g. "Remote, Lisbon")')}
					checked={!!w.abroad_remote}
					onChange={abroad_remote => setWhen({ abroad_remote })}
				/>
			</RuleRow>

			<RuleRow label={t('English')} hint={t('any one is enough')}>
				{ENGLISH_LEVELS.map(([k, label]) => (
					<RuleChip
						key={k}
						on={isIn(w.english, k)}
						onClick={() => setWhen({ english: toggled(w.english, k) })}>
						{tl(label)}
					</RuleChip>
				))}
			</RuleRow>

			<RuleRow label={t('Working time')} hint={t('any one is enough')}>
				{[...meta.employment_types, NOT_STATED].map(([k, label]) => (
					<RuleChip
						key={k}
						on={isIn(w.employment, k)}
						onClick={() => setWhen({ employment: toggled(w.employment, k) })}>
						{tl(label)}
					</RuleChip>
				))}
			</RuleRow>

			<RuleRow label={t('Experience')}>
				<Label className='font-normal leading-normal flex items-center gap-2 text-sm'>
					{t('at most')}
					<Input
						type='number'
						min={0}
						max={20}
						className='h-8 w-20'
						placeholder={t('any')}
						value={yearsValue}
						aria-label={t('Maximum years of experience')}
						onChange={e => setWhen({ max_years: yearsFromInput(e.target.value) })}
					/>
					{t('years')}
				</Label>
				{showYearsHint && (
					<small className='text-hint'>
						{t(
							'when the offer does not state the years – it matches unless it is "senior" ("? experience" badge)',
						)}
					</small>
				)}
			</RuleRow>

			<RuleRow label={t('Contract')}>
				<span className='text-subtle'>{t('only:')}</span>
				{meta.contracts.map(([k, label]) => (
					<RuleChip
						key={k}
						on={isIn(w.contract_only, k)}
						onClick={() => setWhen({ contract_only: toggled(w.contract_only, k) })}>
						{tl(label)}
					</RuleChip>
				))}
				<span className='ml-2 text-sm text-muted-foreground'>{t('contains:')}</span>
				{meta.contracts.map(([k, label]) => (
					<RuleChip
						key={k}
						on={isIn(w.contract_any, k)}
						onClick={() => setWhen({ contract_any: toggled(w.contract_any, k) })}>
						{tl(label)}
					</RuleChip>
				))}
			</RuleRow>

			<RuleRow label={t('Level')}>
				{LEVELS.map(([k, label]) => (
					<RuleChip key={k} on={isIn(w.levels, k)} onClick={() => setWhen({ levels: toggled(w.levels, k) })}>
						{tl(label)}
					</RuleChip>
				))}
			</RuleRow>

			<RuleRow label={t('Category')}>
				<CategoryPicker
					tree={meta.categories}
					chosen={w.categories ?? []}
					onChange={categories => setWhen({ categories })}
					name={t('Job categories of the rule')}
				/>
			</RuleRow>

			<RuleRow label={t('Text')}>
				<RuleListInput
					label={t('title contains')}
					value={w.title_any}
					onChange={title_any => setWhen({ title_any })}
				/>
				<RuleListInput
					label={t('company contains')}
					value={w.company_any}
					onChange={company_any => setWhen({ company_any })}
				/>
			</RuleRow>

			<RuleRow label={t('Salary')}>
				<Label className='font-normal leading-normal flex items-center gap-2 text-sm'>
					{t('salary from')}
					<Input
						type='number'
						min={0}
						step={500}
						className='h-8 w-28'
						placeholder={t('any')}
						value={salaryValue}
						aria-label={t('Minimum salary (PLN/month)')}
						onChange={e => setWhen({ min_salary: Math.max(0, +e.target.value || 0) })}
					/>
					{t('PLN/month')}
				</Label>
			</RuleRow>
		</>
	);
}
