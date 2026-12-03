import { useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { Switch } from '@/shared/components/ui/switch';
import { Toggle } from '@/shared/components/ui/toggle';
import { CheckField } from '@/shared/components/CheckField';
import { cn } from '@/shared/lib/utils';
import type { Meta } from '@/features/meta/types/meta';
import type { Rule, RuleAction, RuleWhen } from '@/features/settings/types/config';

const ACTIONS: [key: string, label: string, action: RuleAction][] = [
	['starred', '★ to Starred', { starred: 1 }],
	['interesting', 'to Interesting', { status: 'interesting' }],
	['rejected', 'to Rejected', { status: 'rejected' }],
	['hidden', 'to Hidden', { status: 'hidden' }],
];
const LEVELS: [string, string][] = [
	['junior', 'Junior'],
	['mid', 'Mid'],
	['senior', 'Senior'],
	['unknown', 'no level'],
];
const ANY_GROUP = 'none';

const isStatusAction = (a: RuleAction): a is { status: 'interesting' | 'rejected' | 'hidden' } => 'status' in a;
const actionKey = (a: RuleAction) => (isStatusAction(a) ? a.status : 'starred');
const actionByKey = (key: string) => ACTIONS.find(([k]) => k === key)?.[2] ?? ACTIONS[0][2];
const isIn = (list: string[] | undefined, v: string) => (list ?? []).includes(v);
const toggled = (list: string[] | undefined, v: string) =>
	isIn(list, v) ? (list ?? []).filter(x => x !== v) : [...(list ?? []), v];
const toList = (s: string) =>
	s
		.split(',')
		.map(x => x.trim())
		.filter(Boolean);
const hasYearsLimit = (w: RuleWhen) => w.max_years != null;
const kmFromInput = (v: string) => (v === '' ? null : Math.max(1, +v));
const yearsFromInput = (v: string) => (v === '' ? null : Math.max(0, +v));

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
			<header className='flex flex-wrap items-center gap-2'>
				<span className='w-6 text-sm font-semibold text-muted-foreground tabular-nums'>{position}.</span>
				<Switch
					checked={r.enabled}
					onCheckedChange={enabled => onChange({ ...r, enabled })}
					aria-label='Rule enabled'
				/>
				<Input
					className='h-8 min-w-60 flex-1'
					value={r.name}
					aria-label='Rule name'
					onChange={e => onChange({ ...r, name: e.target.value })}
				/>
				<Select value={actionKey(r.action)} onValueChange={v => onChange({ ...r, action: actionByKey(v) })}>
					<SelectTrigger size='sm' aria-label='Action' className='w-44'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						{ACTIONS.map(([k, label]) => (
							<SelectItem key={k} value={k}>
								→ {label}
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
					aria-label='Move up'>
					<ArrowUp />
				</Button>
				<Button
					type='button'
					variant='ghost'
					size='icon-sm'
					disabled={isLast}
					onClick={() => onMove(1)}
					aria-label='Move down'>
					<ArrowDown />
				</Button>
				<Button
					type='button'
					variant='ghost'
					size='icon-sm'
					onClick={onRemove}
					aria-label='Delete rule'
					className='text-destructive'>
					<Trash2 />
				</Button>
			</header>

			<Row label='Where' hint='any one is enough'>
				<CheckField label='remote from Poland' checked={!!w.remote} onChange={remote => setWhen({ remote })} />
				<CheckField label='my regions' checked={!!w.my_voi} onChange={my_voi => setWhen({ my_voi })} />
				<label className='flex items-center gap-2 text-sm'>
					commute up to
					<Input
						type='number'
						min={1}
						max={1000}
						className='h-8 w-20'
						placeholder='—'
						value={kmValue}
						aria-label='Maximum commute from home (km)'
						onChange={e => setWhen({ max_km: kmFromInput(e.target.value) })}
					/>
					km
				</label>
				{meta.voivodeships.map(([k, label]) => (
					<Chip key={k} on={isIn(w.voi, k)} onClick={() => setWhen({ voi: toggled(w.voi, k) })}>
						{label}
					</Chip>
				))}
			</Row>

			<Row label='Experience'>
				<label className='flex items-center gap-2 text-sm'>
					at most
					<Input
						type='number'
						min={0}
						max={20}
						className='h-8 w-20'
						placeholder='any'
						value={yearsValue}
						aria-label='Maximum years of experience'
						onChange={e => setWhen({ max_years: yearsFromInput(e.target.value) })}
					/>
					years
				</label>
				{showYearsHint && (
					<small className='text-xs text-muted-foreground'>
						when the offer does not state the years – it matches unless it is "senior" ("? experience"
						badge)
					</small>
				)}
			</Row>

			<Row label='Contract'>
				<span className='text-sm text-muted-foreground'>only:</span>
				{meta.contracts.map(([k, label]) => (
					<Chip
						key={k}
						on={isIn(w.contract_only, k)}
						onClick={() => setWhen({ contract_only: toggled(w.contract_only, k) })}>
						{label}
					</Chip>
				))}
				<span className='ml-2 text-sm text-muted-foreground'>contains:</span>
				{meta.contracts.map(([k, label]) => (
					<Chip
						key={k}
						on={isIn(w.contract_any, k)}
						onClick={() => setWhen({ contract_any: toggled(w.contract_any, k) })}>
						{label}
					</Chip>
				))}
			</Row>

			<Row label='Level'>
				{LEVELS.map(([k, label]) => (
					<Chip key={k} on={isIn(w.levels, k)} onClick={() => setWhen({ levels: toggled(w.levels, k) })}>
						{label}
					</Chip>
				))}
				<Select value={groupValue} onValueChange={v => setWhen({ group: v === ANY_GROUP ? '' : v })}>
					<SelectTrigger size='sm' aria-label='Job title group' className='ml-2'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={ANY_GROUP}>any job title group</SelectItem>
						{meta.title_groups.map(g => (
							<SelectItem key={g.name} value={g.name}>
								group: {g.name}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</Row>

			<Row label='Text'>
				<ListInput label='title contains' value={w.title_any} onChange={title_any => setWhen({ title_any })} />
				<ListInput
					label='company contains'
					value={w.company_any}
					onChange={company_any => setWhen({ company_any })}
				/>
				<label className='flex items-center gap-2 text-sm'>
					salary from
					<Input
						type='number'
						min={0}
						step={500}
						className='h-8 w-28'
						placeholder='any'
						value={salaryValue}
						aria-label='Minimum salary (PLN/month)'
						onChange={e => setWhen({ min_salary: Math.max(0, +e.target.value || 0) })}
					/>
					PLN/month
				</label>
			</Row>
		</li>
	);
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
	return (
		<fieldset className='flex flex-wrap items-center gap-1.5'>
			<legend className='float-left mr-2 w-28 text-sm font-semibold'>
				{label}
				{hint && <small className='block text-xs font-normal text-muted-foreground'>{hint}</small>}
			</legend>
			{children}
		</fieldset>
	);
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
	return (
		<Toggle
			size='sm'
			variant='outline'
			pressed={on}
			onPressedChange={onClick}
			className='h-7 rounded-full px-2.5 text-xs data-[state=on]:border-primary data-[state=on]:bg-accent data-[state=on]:font-semibold'>
			{children}
		</Toggle>
	);
}

/** Word list as comma-separated text (edited locally, saved when the field loses focus). */
function ListInput({ label, value, onChange }: { label: string; value?: string[]; onChange: (v: string[]) => void }) {
	const [text, setText] = useState((value ?? []).join(', '));
	return (
		<label className='flex items-center gap-2 text-sm'>
			{label}
			<Input
				className='h-8 w-56'
				placeholder='e.g. analityk, data'
				value={text}
				onChange={e => setText(e.target.value)}
				onBlur={() => onChange(toList(text))}
			/>
		</label>
	);
}
