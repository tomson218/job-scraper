import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { Switch } from '@/shared/components/ui/switch';
import { CheckField } from '@/shared/components/CheckField';
import { cn } from '@/shared/lib/utils';
import { label as tl, t } from '@/shared/i18n/translate';
import type { Meta } from '@/features/meta/types/meta';
import type { Rule, RuleWhen } from '@/features/settings/types/config';

import {
	ACTIONS,
	ANY_GROUP,
	LEVELS,
	actionByKey,
	actionKey,
	hasYearsLimit,
	isIn,
	kmFromInput,
	toggled,
	yearsFromInput,
} from '@/features/rules/lib/ruleCard';
import { RuleRow } from '@/features/rules/components/RuleRow';
import { RuleChip } from '@/features/rules/components/RuleChip';
import { RuleListInput } from '@/features/rules/components/RuleListInput';
import { Label } from '@/shared/components/ui/label';

interface Props {
	rule: Rule;
	/** rule number on the list (from 1) */
	position: number;
	meta: Meta;
	isFirst: boolean;
	isLast: boolean;
	onChange: (rule: Rule) => void;
	onRemove: () => void;
	onMove: (d: -1 | 1) => void;
}

/** One rule: name, action, conditions (locations OR-ed, the rest AND-ed). */
export function RuleCard({ rule: r, position, meta, isFirst, isLast, onChange, onRemove, onMove }: Props) {
	const w = r.when;
	const setWhen = (patch: Partial<RuleWhen>) => onChange({ ...r, when: { ...w, ...patch } });
	const showYearsHint = hasYearsLimit(w);
	const yearsValue = w.max_years ?? '';
	const kmValue = w.max_km ?? '';
	const groupValue = w.group || ANY_GROUP;
	const salaryValue = w.min_salary || '';

	return (
		<li className={cn('grid gap-3 rounded-xl border bg-card p-3.5', !r.enabled && 'opacity-60')}>
			<header className='cluster'>
				<span className='w-6 text-sm font-semibold text-muted-foreground tabular-nums'>{position}.</span>
				<Switch
					checked={r.enabled}
					onCheckedChange={enabled => onChange({ ...r, enabled })}
					aria-label={t('Rule enabled')}
				/>
				<Input
					className='h-8 min-w-60 flex-1'
					value={r.name}
					aria-label={t('Rule name')}
					onChange={e => onChange({ ...r, name: e.target.value })}
				/>
				<Select value={actionKey(r.action)} onValueChange={v => onChange({ ...r, action: actionByKey(v) })}>
					<SelectTrigger size='sm' aria-label={t('Action')} className='w-44'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{ACTIONS.map(([k, label]) => (
							<SelectItem key={k} value={k}>
								→ {tl(label)}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<Button
					type='button'
					variant='ghost'
					size='icon-sm'
					disabled={isFirst}
					onClick={() => onMove(-1)}
					aria-label={t('Move up')}>
					<ArrowUp />
				</Button>
				<Button
					type='button'
					variant='ghost'
					size='icon-sm'
					disabled={isLast}
					onClick={() => onMove(1)}
					aria-label={t('Move down')}>
					<ArrowDown />
				</Button>
				<Button
					type='button'
					variant='ghost'
					size='icon-sm'
					onClick={onRemove}
					aria-label={t('Delete rule')}
					className='text-destructive'>
					<Trash2 />
				</Button>
			</header>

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
				<Select value={groupValue} onValueChange={v => setWhen({ group: v === ANY_GROUP ? '' : v })}>
					<SelectTrigger size='sm' aria-label={t('Job title group')} className='ml-2'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={ANY_GROUP}>{t('any job title group')}</SelectItem>
						{meta.title_groups.map(g => (
							<SelectItem key={g.name} value={g.name}>
								{t('group: {name}', { name: g.name })}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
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
		</li>
	);
}
