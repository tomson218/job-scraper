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
	['remote', 'Zdalnie'],
	['hybrid', 'Hybrydowo'],
	['office', 'Stacjonarnie'],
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
		<Section title='Twarde wymagania' hint='oferty, które ich wyraźnie nie spełniają, dostaną znaczek ⚠ na liście'>
			<p className='flex flex-wrap items-end gap-4'>
				<Field label='Minimum na UoP' hint='zł brutto / miesiąc'>
					<Input placeholder='np. 8000' {...amount('min_salary_uop')} />
				</Field>
				<Field label='Minimum na B2B' hint='zł netto / miesiąc (faktura)'>
					<Input placeholder='np. 12000' {...amount('min_salary_b2b')} />
				</Field>
				<Field label='Dojazd maks.' hint='km samochodem z domu'>
					<Input placeholder='np. 60' {...amount('max_km')} />
				</Field>
				<Field label='Czas dojazdu maks.' hint='minut'>
					<Input placeholder='np. 45' {...amount('max_minutes')} />
				</Field>
			</p>
			<fieldset className='grid gap-2'>
				<legend className='text-sm font-semibold'>Akceptowane umowy</legend>
				<small className='text-xs text-muted-foreground'>nic nie zaznaczone = każda umowa</small>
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
				<legend className='text-sm font-semibold'>Akceptowany tryb pracy</legend>
				<small className='text-xs text-muted-foreground'>nic nie zaznaczone = każdy tryb</small>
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
			<Field label='Technologie, których unikam' hint='jedna w linii lub po przecinku, np. PHP, WordPress'>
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
