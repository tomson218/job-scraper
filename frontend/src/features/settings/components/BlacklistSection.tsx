import { Textarea } from '@/shared/components/ui/textarea';
import { Field, Section } from '@/shared/components/FormParts';
import type { Draft } from '@/features/settings/types/draft';
import { t } from '@/shared/translations/translate';

interface Props {
	draft: Draft;
	onChange: (patch: Partial<Draft>) => void;
}

/** Blacklists (job categories are built in – they are chosen in the rules and above the offer list). */
export function BlacklistSection({ draft: d, onChange: set }: Props) {
	return (
		<Section title={t('Blacklists')} hint={t('matching new offers go to Hidden')}>
			<fieldset className='grid gap-4 md:grid-cols-3' aria-label={t('Blacklists')}>
				<Field
					label={t('Job title contains (one per line)')}
					hint={
						<>
							{t('e.g.')} <code>magazynier</code>, <code>praca na produkcji</code>
						</>
					}>
					<Textarea
						rows={5}
						spellCheck={false}
						className='code-field'
						value={d.blTitles}
						onChange={e => set({ blTitles: e.target.value })}
					/>
				</Field>
				<Field label={t('Company contains (one per line)')}>
					<Textarea
						rows={5}
						spellCheck={false}
						className='code-field'
						value={d.blCompanies}
						onChange={e => set({ blCompanies: e.target.value })}
					/>
				</Field>
				<Field
					label={t('Excluding phrases in the offer text')}
					hint={t('checked during "Check if still online" (and in the title / tags)')}>
					<Textarea
						rows={5}
						spellCheck={false}
						className='code-field'
						value={d.blPhrases}
						onChange={e => set({ blPhrases: e.target.value })}
					/>
				</Field>
			</fieldset>
		</Section>
	);
}
