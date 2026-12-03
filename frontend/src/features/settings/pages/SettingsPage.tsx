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
			<PageHeader title='Ustawienia' description='Zapisują się do data/config.json na Twoim komputerze.' />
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
			onSuccess: () => toast.success('Zapisano ustawienia'),
			onError: e => toast.error('Nie zapisano: ' + e.message),
		});

	return (
		<form
			className='grid gap-5'
			onSubmit={e => {
				e.preventDefault();
				submit();
			}}>
			<fieldset className='grid gap-5 md:grid-cols-2'>
				<legend className='sr-only'>Wyszukiwanie</legend>
				<Field
					label='Frazy (jedna w linii)'
					hint={
						<>
							Warianty oddzielaj „|” – pierwszy idzie do wyszukiwarek portali, pozostałe służą do
							dopasowania, np. <code>C#|.NET</code>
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
				<section className='grid content-start gap-4' aria-label='Filtrowanie i pobieranie'>
					<Field
						label='Pomijaj oferty, których tytuł zawiera (jedna w linii)'
						hint={
							<>
								np. <code>senior</code>, <code>lead</code>, <code>principal</code>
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
						<Field label='Stron na frazę'>
							<Input
								type='number'
								min={1}
								max={10}
								className='w-24'
								value={d.pages}
								onChange={e => set({ pages: +e.target.value })}
							/>
						</Field>
						<Field label='Lokalizacja (LinkedIn)' className='flex-1'>
							<Input value={d.location} onChange={e => set({ location: e.target.value })} />
						</Field>
					</p>
					<SwitchRow
						checked={d.visible}
						onChange={visible => set({ visible })}
						label='Pokazuj okno przeglądarki podczas pobierania (pomaga, gdy portal blokuje)'
					/>
				</section>
			</fieldset>

			<Section title='Moje regiony' hint='skrót „moje regiony” w filtrze województw'>
				<fieldset
					className='grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-x-3 gap-y-2'
					aria-label='Moje województwa'>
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
				title='Reguły automatyczne'
				hint='porządkują nowe oferty; pierwsza pasująca reguła wygrywa, czarne listy działają przed nimi'>
				<SwitchRow
					checked={d.rulesAuto}
					onChange={rulesAuto => set({ rulesAuto })}
					label='Stosuj automatycznie po każdym pobraniu (po sprawdzeniu aktualności)'
				/>
				<p className='text-xs text-muted-foreground'>
					Reguły ruszają tylko oferty o statusie „nowa”, bez gwiazdki i niezmienione wcześniej przez regułę –
					Twoich ręcznych zmian nie nadpisują. Ostatnie zastosowanie cofniesz przyciskiem „Cofnij reguły” nad
					listą ofert.
				</p>
				<RulesEditor rules={d.rules} onChange={rules => set({ rules })} meta={meta} previewBody={previewBody} />
			</Section>

			<Section title='Czarne listy' hint='pasujące nowe oferty trafiają do Ukrytych'>
				<fieldset className='grid gap-4 md:grid-cols-3' aria-label='Czarne listy'>
					<Field
						label='Stanowisko zawiera (jedno w linii)'
						hint={
							<>
								np. <code>magazynier</code>, <code>praca na produkcji</code>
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
					<Field label='Firma zawiera (jedna w linii)'>
						<Textarea
							rows={5}
							spellCheck={false}
							className='field-sizing-fixed font-mono text-xs'
							value={d.blCompanies}
							onChange={e => set({ blCompanies: e.target.value })}
						/>
					</Field>
					<Field
						label='Frazy wykluczające w treści oferty'
						hint='sprawdzane przy „Sprawdź aktualność” (i w tytule / tagach)'>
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

			<Section title='Grupy stanowisk' hint='zakładki „Stanowiska” nad listą ofert'>
				<Field
					label='Jedna grupa w linii: Nazwa: wzorzec | wzorzec'
					hint={
						<>
							wzorzec pasuje do początku słowa w tytule, bez wielkości liter i polskich znaków –{' '}
							<code>magazyn</code> łapie „Magazynier”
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

			<Section title='Follow-up po aplikowaniu'>
				<Field label='Przypomnij po (dniach bez odpowiedzi)'>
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

			<Section title='Aktualność ofert'>
				<p className='flex flex-wrap items-end gap-6'>
					<SwitchRow
						checked={d.aliveAfter}
						onChange={aliveAfter => set({ aliveAfter })}
						label='Sprawdzaj automatycznie po każdym pobraniu'
					/>
					<Field label='Sprawdzaj ponownie po (godz.)'>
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

			<Section title='Portale'>
				<fieldset
					className='grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-x-4 gap-y-2.5'
					aria-label='Włączone portale'>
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
							<Field label='Adresy list ofert' hint='jeden adres w linii, {kw} = fraza'>
								<Textarea
									rows={2}
									spellCheck={false}
									className='field-sizing-fixed font-mono text-xs'
									value={(s.list_urls ?? []).join('\n')}
									onChange={e => setSource(key, { list_urls: e.target.value.split('\n') })}
								/>
							</Field>
							<Field label='Wzorzec linku oferty'>
								<Input
									className='font-mono text-xs'
									value={s.link_pattern ?? ''}
									onChange={e => setSource(key, { link_pattern: e.target.value })}
								/>
							</Field>
						</fieldset>
					))}
			</Section>

			<Section title='Ostatnie pobrania'>
				<ol className='grid max-h-48 gap-1 overflow-auto text-sm' aria-label='Ostatnie pobrania'>
					{!meta.runs.length && <li className='text-muted-foreground'>Jeszcze nic nie pobierano.</li>}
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
										{sourceNames[k] ?? k}: {x.error ? 'błąd' : `${x.found} (+${x.new})`}
									</span>
								</span>
							))}
						</li>
					))}
				</ol>
			</Section>

			<footer className='sticky bottom-0 -mx-4 flex justify-end gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur sm:-mx-7 sm:px-7'>
				<Button type='button' variant='outline' onClick={() => setD(toDraft(initial))}>
					<RotateCcw /> Cofnij zmiany
				</Button>
				<Button type='submit' disabled={save.isPending}>
					{save.isPending ? <Loader2 className='animate-spin' /> : <Save />} Zapisz
				</Button>
			</footer>
		</form>
	);
}
