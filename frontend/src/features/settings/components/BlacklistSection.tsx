import { Textarea } from '@/shared/components/ui/textarea';
import { Field, Section } from '@/shared/components/FormParts';
import type { Draft } from '@/features/settings/types/draft';

interface Props {
	draft: Draft;
	onChange: (patch: Partial<Draft>) => void;
}

/** Blacklists and job title groups. */
export function BlacklistSection({ draft: d, onChange: set }: Props) {
	return (
		<>
			<Section title='Blacklists' hint='matching new offers go to Hidden'>
				<fieldset className='grid gap-4 md:grid-cols-3' aria-label='Blacklists'>
					<Field
						label='Job title contains (one per line)'
						hint={
							<>
								e.g. <code>magazynier</code>, <code>praca na produkcji</code>
							</>
						}>
						<Textarea
							rows={5}
							spellCheck={false}
							className='field-sizing-fixed font-mono text-xs'
							value={d.blTitles}
							onChange={e => set({ blTitles: e.target.value })}
						/>
					</Field>
					<Field label='Company contains (one per line)'>
						<Textarea
							rows={5}
							spellCheck={false}
							className='field-sizing-fixed font-mono text-xs'
							value={d.blCompanies}
							onChange={e => set({ blCompanies: e.target.value })}
						/>
					</Field>
					<Field
						label='Excluding phrases in the offer text'
						hint='checked during "Check if still online" (and in the title / tags)'>
						<Textarea
							rows={5}
							spellCheck={false}
							className='field-sizing-fixed font-mono text-xs'
							value={d.blPhrases}
							onChange={e => set({ blPhrases: e.target.value })}
						/>
					</Field>
				</fieldset>
			</Section>

			<Section title='Job title groups' hint='the "Job titles" tabs above the offer list'>
				<Field
					label='One group per line: Name: pattern | pattern'
					hint={
						<>
							a pattern matches the start of a word in the title, ignoring case and Polish characters –{' '}
							<code>magazyn</code> catches "Magazynier"
						</>
					}>
					<Textarea
						rows={6}
						spellCheck={false}
						className='field-sizing-fixed font-mono text-xs'
						value={d.groups}
						onChange={e => set({ groups: e.target.value })}
					/>
				</Field>
			</Section>
		</>
	);
}
