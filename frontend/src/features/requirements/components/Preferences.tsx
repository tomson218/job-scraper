import { Field, Section } from '@/shared/components/FormParts';
import { Input } from '@/shared/components/ui/input';
import { Textarea } from '@/shared/components/ui/textarea';
import type { RequirementsDraft } from '@/features/requirements/types/draft';

interface Props {
	draft: RequirementsDraft;
	onChange: (patch: Partial<RequirementsDraft>) => void;
}

/** Wishes and free-text notes – not checked by the panel, read by the AI agent (data/requirements.md). */
export function Preferences({ draft: d, onChange }: Props) {
	return (
		<>
			<Section title='Preferences' hint='they do not block offers – they help the AI agent judge what suits you'>
				<p className='flex flex-wrap items-end gap-4'>
					<Field label='Expected salary' hint='PLN gross / month'>
						<Input
							inputMode='numeric'
							className='w-40'
							placeholder='e.g. 11000'
							value={d.desired_salary}
							onChange={e => onChange({ desired_salary: e.target.value })}
						/>
					</Field>
					<Field label='Availability' hint='start date / notice period'>
						<Input
							className='w-64'
							placeholder='e.g. immediately, 1 month notice'
							value={d.start}
							onChange={e => onChange({ start: e.target.value })}
						/>
					</Field>
					<Field label='Languages'>
						<Input
							className='w-64'
							placeholder='e.g. English B2'
							value={d.languages}
							onChange={e => onChange({ languages: e.target.value })}
						/>
					</Field>
				</p>
				<p className='grid gap-4 sm:grid-cols-2'>
					<Field label='Technologies I want to work with' hint='one per line or comma-separated'>
						<Textarea
							rows={3}
							value={d.want_skills}
							onChange={e => onChange({ want_skills: e.target.value })}
						/>
					</Field>
					<Field label='Important benefits' hint='e.g. private healthcare, Multisport'>
						<Textarea rows={3} value={d.benefits} onChange={e => onChange({ benefits: e.target.value })} />
					</Field>
				</p>
			</Section>
			<Section title='Notes for the AI agent' hint='in your own words – what you are looking for and what not'>
				<Textarea
					rows={6}
					aria-label='Notes for the AI agent'
					placeholder='e.g. I am looking for a data job (SQL, Power BI). Warehouse only on an employment contract and no night shifts. Not interested in sales or call centres.'
					value={d.notes}
					onChange={e => onChange({ notes: e.target.value })}
				/>
			</Section>
		</>
	);
}
