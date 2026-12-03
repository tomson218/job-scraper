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
			<Section title='Preferencje' hint='nie blokują ofert – pomagają agentowi AI ocenić, co Ci odpowiada'>
				<p className='flex flex-wrap items-end gap-4'>
					<Field label='Oczekiwane wynagrodzenie' hint='zł brutto / miesiąc'>
						<Input
							inputMode='numeric'
							className='w-40'
							placeholder='np. 11000'
							value={d.desired_salary}
							onChange={e => onChange({ desired_salary: e.target.value })}
						/>
					</Field>
					<Field label='Dostępność' hint='od kiedy / okres wypowiedzenia'>
						<Input
							className='w-64'
							placeholder='np. od zaraz, 1 miesiąc wypowiedzenia'
							value={d.start}
							onChange={e => onChange({ start: e.target.value })}
						/>
					</Field>
					<Field label='Języki'>
						<Input
							className='w-64'
							placeholder='np. angielski B2'
							value={d.languages}
							onChange={e => onChange({ languages: e.target.value })}
						/>
					</Field>
				</p>
				<p className='grid gap-4 sm:grid-cols-2'>
					<Field label='Technologie, z którymi chcę pracować' hint='jedna w linii lub po przecinku'>
						<Textarea
							rows={3}
							value={d.want_skills}
							onChange={e => onChange({ want_skills: e.target.value })}
						/>
					</Field>
					<Field label='Ważne benefity' hint='np. prywatna opieka medyczna, Multisport'>
						<Textarea rows={3} value={d.benefits} onChange={e => onChange({ benefits: e.target.value })} />
					</Field>
				</p>
			</Section>
			<Section title='Notatki dla agenta AI' hint='własnymi słowami – czego szukasz, a czego nie'>
				<Textarea
					rows={6}
					aria-label='Notatki dla agenta AI'
					placeholder='np. Szukam pracy z danymi (SQL, Power BI). Magazyn tylko na UoP i bez nocnych zmian. Nie interesuje mnie sprzedaż ani call center.'
					value={d.notes}
					onChange={e => onChange({ notes: e.target.value })}
				/>
			</Section>
		</>
	);
}
