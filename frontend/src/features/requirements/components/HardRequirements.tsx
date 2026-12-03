import type { ChangeEvent } from 'react';
import { CheckField } from '@/shared/components/CheckField';
import { Field, Section } from '@/shared/components/FormParts';
import { Input } from '@/shared/components/ui/input';
import { Textarea } from '@/shared/components/ui/textarea';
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

const WORK_MODES: [AcceptedWorkMode, string][] = [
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
		<Section title='Hard requirements' hint='offers that clearly break them get a ⚠ badge in the list'>
			<p className='flex flex-wrap items-end gap-4'>
				<Field label='Minimum on employment contract (UoP)' hint='PLN gross / month'>
					<Input placeholder='e.g. 8000' {...amount('min_salary_uop')} />
				</Field>
				<Field label='Minimum on B2B' hint='PLN net / month (invoice)'>
					<Input placeholder='e.g. 12000' {...amount('min_salary_b2b')} />
				</Field>
				<Field label='Max commute' hint='km by car from home'>
					<Input placeholder='e.g. 60' {...amount('max_km')} />
				</Field>
				<Field label='Max commute time' hint='minutes'>
					<Input placeholder='e.g. 45' {...amount('max_minutes')} />
				</Field>
			</p>
			<fieldset className='grid gap-2'>
				<legend className='text-sm font-semibold'>Accepted contracts</legend>
				<small className='text-xs text-muted-foreground'>nothing selected = any contract</small>
				<p className='flex flex-wrap gap-4'>
					{contractOptions.map(([key, label]) => (
						<CheckField
							key={key}
							label={label}
							checked={d.contracts.includes(key)}
							onChange={() => onChange({ contracts: toggle(d.contracts, key) })}
						/>
					))}
				</p>
			</fieldset>
			<fieldset className='grid gap-2'>
				<legend className='text-sm font-semibold'>Accepted work mode</legend>
				<small className='text-xs text-muted-foreground'>nothing selected = any mode</small>
				<p className='flex flex-wrap gap-4'>
					{WORK_MODES.map(([key, label]) => (
						<CheckField
							key={key}
							label={label}
							checked={d.work_modes.includes(key)}
							onChange={() => onChange({ work_modes: toggle(d.work_modes, key) })}
						/>
					))}
				</p>
			</fieldset>
			<Field label='Technologies I avoid' hint='one per line or comma-separated, e.g. PHP, WordPress'>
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
