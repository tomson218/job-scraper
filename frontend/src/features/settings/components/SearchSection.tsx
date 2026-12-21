import { Input } from '@/shared/components/ui/input';
import { Textarea } from '@/shared/components/ui/textarea';
import { Field, Section, SwitchRow } from '@/shared/components/FormParts';
import type { Meta } from '@/features/meta/types/meta';
import { SearchPicks } from '@/features/settings/components/SearchPicks';
import type { Draft } from '@/features/settings/types/draft';
import { t } from '@/shared/translations/translate';

interface Props {
	draft: Draft;
	onChange: (patch: Partial<Draft>) => void;
	meta: Pick<Meta, 'categories' | 'skill_names'>;
}

/** Picked roles and skills, own phrases, excluded titles, pages, location and the browser window. */
export function SearchSection({ draft: d, onChange: set, meta }: Props) {
	return (
		<Section title={t('Search')}>
			<fieldset className='grid gap-5 md:grid-cols-2'>
				<legend className='sr-only'>{t('Search')}</legend>
				<section className='grid content-start gap-4' aria-label={t('What to search for')}>
					<SearchPicks draft={d} onChange={set} tree={meta.categories} skillNames={meta.skill_names} />
					<Field
						label={t('Own phrases (one per line)')}
						hint={
							<>
								{t(
									'Separate variants with "|" – the first goes to the job board searches, the rest are used for matching, e.g.',
								)}{' '}
								<code>C#|.NET</code>
							</>
						}>
						<Textarea
							rows={6}
							spellCheck={false}
							className='code-field'
							value={d.keywords}
							onChange={e => set({ keywords: e.target.value })}
						/>
					</Field>
				</section>
				<section className='grid content-start gap-4' aria-label={t('Filtering and fetching')}>
					<Field
						label={t('Skip offers whose title contains (one per line)')}
						hint={
							<>
								{t('e.g.')} <code>senior</code>, <code>lead</code>, <code>principal</code>
							</>
						}>
						<Textarea
							rows={5}
							spellCheck={false}
							className='code-field'
							value={d.exclude}
							onChange={e => set({ exclude: e.target.value })}
						/>
					</Field>
					<fieldset className='field-row items-stretch'>
						<Field label={t('Pages per phrase')}>
							<Input
								type='number'
								min={1}
								max={10}
								className='w-24'
								value={d.pages}
								onChange={e => set({ pages: +e.target.value })}
							/>
						</Field>
						<Field label={t('Location (LinkedIn)')} className='flex-1'>
							<Input value={d.location} onChange={e => set({ location: e.target.value })} />
						</Field>
					</fieldset>
					<SwitchRow
						checked={d.visible}
						onChange={visible => set({ visible })}
						label={t('Show the browser window while fetching (helps when a job board blocks)')}
					/>
				</section>
			</fieldset>
		</Section>
	);
}
