import { Input } from '@/shared/components/ui/input';
import { Textarea } from '@/shared/components/ui/textarea';
import { Field, SwitchRow } from '@/shared/components/FormParts';
import type { Draft } from '@/features/settings/types/draft';

interface Props {
	draft: Draft;
	onChange: (patch: Partial<Draft>) => void;
}

/** Phrases, excluded titles, pages, location and the browser window. */
export function SearchSection({ draft: d, onChange: set }: Props) {
	return (
		<>
			<fieldset className='grid gap-5 md:grid-cols-2'>
				<legend className='sr-only'>Search</legend>
				<Field
					label='Phrases (one per line)'
					hint={
						<>
							Separate variants with "|" – the first goes to the job board searches, the rest are used for
							matching, e.g. <code>C#|.NET</code>
						</>
					}>
					<Textarea
						rows={12}
						spellCheck={false}
						className='field-sizing-fixed font-mono text-xs'
						value={d.keywords}
						onChange={e => set({ keywords: e.target.value })}
					/>
				</Field>
				<section className='grid content-start gap-4' aria-label='Filtering and fetching'>
					<Field
						label='Skip offers whose title contains (one per line)'
						hint={
							<>
								e.g. <code>senior</code>, <code>lead</code>, <code>principal</code>
							</>
						}>
						<Textarea
							rows={5}
							spellCheck={false}
							className='field-sizing-fixed font-mono text-xs'
							value={d.exclude}
							onChange={e => set({ exclude: e.target.value })}
						/>
					</Field>
					<p className='flex flex-wrap gap-4'>
						<Field label='Pages per phrase'>
							<Input
								type='number'
								min={1}
								max={10}
								className='w-24'
								value={d.pages}
								onChange={e => set({ pages: +e.target.value })}
							/>
						</Field>
						<Field label='Location (LinkedIn)' className='flex-1'>
							<Input value={d.location} onChange={e => set({ location: e.target.value })} />
						</Field>
					</p>
					<SwitchRow
						checked={d.visible}
						onChange={visible => set({ visible })}
						label='Show the browser window while fetching (helps when a job board blocks)'
					/>
				</section>
			</fieldset>
		</>
	);
}
