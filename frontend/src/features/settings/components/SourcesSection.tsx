import { Input } from '@/shared/components/ui/input';
import { Textarea } from '@/shared/components/ui/textarea';
import { Field, Section, SwitchRow } from '@/shared/components/FormParts';
import type { Config, SourceConfig } from '@/features/settings/types/config';
import type { Draft } from '@/features/settings/types/draft';
import { t } from '@/shared/translations/translate';

interface Props {
	draft: Draft;
	setSource: (key: keyof Config['sources'], patch: Partial<SourceConfig>) => void;
}

/** Which job boards are fetched and, for the list-based ones, their addresses. */
export function SourcesSection({ draft: d, setSource }: Props) {
	return (
		<Section title={t('Job boards')}>
			<fieldset
				className='grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-x-4 gap-y-2.5'
				aria-label={t('Enabled job boards')}>
				{Object.entries(d.sources).map(([key, s]) => (
					<SwitchRow
						key={key}
						checked={s.enabled}
						onChange={enabled => setSource(key, { enabled })}
						label={s.name || key}
					/>
				))}
			</fieldset>
			{Object.entries(d.sources)
				.filter(([, s]) => s.list_urls)
				.map(([key, s]) => (
					<fieldset key={key} className='stack-xs'>
						<legend className='mb-1.5 text-sm font-semibold'>{s.name}</legend>
						<Field label={t('Offer list addresses')} hint={t('one address per line, {kw} = phrase')}>
							<Textarea
								rows={2}
								spellCheck={false}
								className='code-field'
								value={(s.list_urls ?? []).join('\n')}
								onChange={e => setSource(key, { list_urls: e.target.value.split('\n') })}
							/>
						</Field>
						<Field label={t('Offer link pattern')}>
							<Input
								className='font-mono text-xs'
								value={s.link_pattern ?? ''}
								onChange={e => setSource(key, { link_pattern: e.target.value })}
							/>
						</Field>
					</fieldset>
				))}
		</Section>
	);
}
