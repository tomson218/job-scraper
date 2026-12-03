import { useState } from 'react';
import { Loader2, RotateCcw, Save } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Textarea } from '@/shared/components/ui/textarea';
import { CheckField } from '@/shared/components/CheckField';
import { PageHeader, PageState } from '@/shared/components/Page';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import type { Meta } from '@/features/meta/types/meta';
import { dateTime, lines } from '@/shared/lib/format';
import { useConfig } from '@/features/settings/api/queries/useConfig';
import { useSaveConfig } from '@/features/settings/api/mutations/useSaveConfig';
import { textToGroups, toConfigUpdate, toDraft } from '@/features/settings/model/draft';
import type { Config, SourceConfig } from '@/features/settings/types/config';
import type { Draft } from '@/features/settings/types/draft';
import { Field, Section, SwitchRow } from '@/shared/components/FormParts';
import { RulesEditor } from '@/features/rules/components/RulesEditor';
import { NotifySection } from '@/features/settings/components/NotifySection';
import { TravelSection } from '@/features/settings/components/TravelSection';
import type { RulesPreviewBody } from '@/features/rules/types/rules';

/** The /settings view – phrases, job boards, regions, liveness, scrape history (CV profiles: /cv). */
export function SettingsPage() {
	const cfg = useConfig();
	const meta = useMeta();
	return (
		<main className='mx-auto max-w-6xl px-4 pb-24 sm:px-7'>
			<PageHeader title='Settings' description='Saved to data/config.json on your computer.' />
			{cfg.data && meta.data ? (
				// no data-dependent `key`: after saving the form does NOT remount – otherwise mutate()'s onSuccess
				// (the "Zapisano" notification) would be lost; "Cofnij zmiany" goes back to the last saved data
				<SettingsForm initial={cfg.data} meta={meta.data} />
			) : (
				<PageState error={cfg.error ?? meta.error} />
			)}
		</main>
	);
}

function SettingsForm({ initial, meta }: { initial: Config; meta: Meta }) {
	const save = useSaveConfig();
	const [d, setD] = useState<Draft>(() => toDraft(initial));
	const set = (patch: Partial<Draft>) => setD(x => ({ ...x, ...patch }));
	const setSource = (key: keyof Config['sources'], patch: Partial<SourceConfig>) =>
		setD(x => ({ ...x, sources: { ...x.sources, [key]: { ...x.sources[key], ...patch } } }));
	const sourceNames = Object.fromEntries(meta.sources.map(s => [s.key, s.name]));

	const previewBody: RulesPreviewBody = {
		blacklist: { titles: lines(d.blTitles), companies: lines(d.blCompanies), phrases: lines(d.blPhrases) },
		title_groups: textToGroups(d.groups),
		my_voivodeships: d.myVoi,
	};

	const submit = () =>
		save.mutate(toConfigUpdate(d), {
			onSuccess: () => toast.success('Settings saved'),
			onError: e => toast.error('Not saved: ' + e.message),
		});

	return (
		<form
			className='grid gap-5'
			onSubmit={e => {
				e.preventDefault();
				submit();
			}}>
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

			<Section title='My regions' hint='the "my regions" shortcut in the region filter'>
				<fieldset
					className='grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-x-3 gap-y-2'
					aria-label='My regions'>
					{meta.voivodeships.map(([k, label]) => (
						<CheckField
							key={k}
							label={label}
							checked={d.myVoi.includes(k)}
							onChange={on => set({ myVoi: on ? [...d.myVoi, k] : d.myVoi.filter(x => x !== k) })}
						/>
					))}
				</fieldset>
			</Section>

			<Section
				title='Automatic rules'
				hint='they sort new offers; the first matching rule wins, blacklists run before them'>
				<SwitchRow
					checked={d.rulesAuto}
					onChange={rulesAuto => set({ rulesAuto })}
					label='Apply automatically after every fetch (after the "still online" check)'
				/>
				<p className='text-xs text-muted-foreground'>
					Rules only touch offers with the status "new", not starred and not changed by a rule before – they
					never overwrite your own changes. Undo the last run with "Undo rules" above the offer list.
				</p>
				<RulesEditor rules={d.rules} onChange={rules => set({ rules })} meta={meta} previewBody={previewBody} />
			</Section>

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

			<TravelSection draft={d} onChange={set} />

			<NotifySection draft={d} onChange={set} />

			<Section title='Follow-up after applying'>
				<Field label='Remind after (days without a reply)'>
					<Input
						type='number'
						min={1}
						max={365}
						className='w-24'
						value={d.followupDays}
						onChange={e => set({ followupDays: +e.target.value })}
					/>
				</Field>
			</Section>

			<Section title='Offer liveness'>
				<p className='flex flex-wrap items-end gap-6'>
					<SwitchRow
						checked={d.aliveAfter}
						onChange={aliveAfter => set({ aliveAfter })}
						label='Check automatically after every fetch'
					/>
					<Field label='Check again after (hours)'>
						<Input
							type='number'
							min={1}
							max={720}
							className='w-24'
							value={d.aliveHours}
							onChange={e => set({ aliveHours: +e.target.value })}
						/>
					</Field>
				</p>
			</Section>

			<Section title='Job boards'>
				<fieldset
					className='grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-x-4 gap-y-2.5'
					aria-label='Enabled job boards'>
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
						<fieldset key={key} className='grid gap-1.5'>
							<legend className='mb-1.5 text-sm font-semibold'>{s.name}</legend>
							<Field label='Offer list addresses' hint='one address per line, {kw} = phrase'>
								<Textarea
									rows={2}
									spellCheck={false}
									className='field-sizing-fixed font-mono text-xs'
									value={(s.list_urls ?? []).join('\n')}
									onChange={e => setSource(key, { list_urls: e.target.value.split('\n') })}
								/>
							</Field>
							<Field label='Offer link pattern'>
								<Input
									className='font-mono text-xs'
									value={s.link_pattern ?? ''}
									onChange={e => setSource(key, { link_pattern: e.target.value })}
								/>
							</Field>
						</fieldset>
					))}
			</Section>

			<Section title='Recent fetches'>
				<ol className='grid max-h-48 gap-1 overflow-auto text-sm' aria-label='Recent fetches'>
					{!meta.runs.length && <li className='text-muted-foreground'>Nothing has been fetched yet.</li>}
					{meta.runs.map(r => (
						<li key={r.finished}>
							<time dateTime={r.finished} className='font-semibold'>
								{dateTime(r.finished)}
							</time>{' '}
							—
							{Object.entries(r.stats).map(([k, x], i) => (
								<span key={k}>
									{i > 0 && ' · '}
									<span className={x.error ? 'text-destructive' : ''} title={x.error ?? ''}>
										{sourceNames[k] ?? k}: {x.error ? 'error' : `${x.found} (+${x.new})`}
									</span>
								</span>
							))}
						</li>
					))}
				</ol>
			</Section>

			<footer className='sticky bottom-0 -mx-4 flex justify-end gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur sm:-mx-7 sm:px-7'>
				<Button type='button' variant='outline' onClick={() => setD(toDraft(initial))}>
					<RotateCcw /> Undo changes
				</Button>
				<Button type='submit' disabled={save.isPending}>
					{save.isPending ? <Loader2 className='animate-spin' /> : <Save />} Save
				</Button>
			</footer>
		</form>
	);
}
