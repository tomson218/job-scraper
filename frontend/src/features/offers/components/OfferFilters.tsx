import { useEffect, useState, type ReactNode } from 'react';
import { Search, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { Separator } from '@/shared/components/ui/separator';
import { Slider } from '@/shared/components/ui/slider';
import { Toggle } from '@/shared/components/ui/toggle';
import { CheckField } from '@/shared/components/CheckField';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import type { ExpFilter, Filters as F, MaxLevel, Sort } from '@/features/offers/types/filters';
import type { FiltersUpdate } from '@/features/offers/types/ui';
import { LEVEL_TXT } from '@/features/offers/lib/format';
import { toggle } from '@/features/offers/lib/toggle';
import { VoivodeshipPicker } from '@/features/offers/components/VoivodeshipPicker';

interface Props {
	filters: F;
	update: FiltersUpdate;
	clear: () => void;
}

const NO_CV = 'none'; // Radix Select does not allow an empty value
const ANY_EXP = 'any';
const EXP_YEARS = ['1', '2', '3', '5'] as const;
const KM_OPTIONS = [20, 40, 60, 80, 120, 200] as const;
const expLabel = (n: (typeof EXP_YEARS)[number]) => `Doświadczenie: do ${n} ${n === '1' ? 'roku' : 'lat'}`;

/** The search box and all filters of the offer list. */
export function OfferFilters({ filters: f, update, clear }: Props) {
	const { data: meta } = useMeta();
	const st = meta?.stats;
	const isAppliedTab = f.status === 'applied';
	const followupLabel = `Czekające na follow-up (> ${meta?.followup_days ?? 14} dni)`;
	const voiRemoteLabel = `+ zdalne z Polski (${st?.remote ?? 0})`;
	const home = meta?.home ?? 'Jędrzejów';
	const anyDistanceLabel = `Dojazd z ${home}: dowolny`;
	const nearestLabel = `Najbliżej (dojazd z ${home})`;

	// search box debounced by 250 ms
	const [q, setQ] = useState<F['q']>(f.q);
	useEffect(() => setQ(f.q), [f.q]);
	useEffect(() => {
		if (q.trim() === f.q) return;
		const t = setTimeout(() => update({ q: q.trim() }), 250);
		return () => clearTimeout(t);
	}, [q, f.q, update]);

	// a CV profile that has disappeared from the settings
	useEffect(() => {
		if (meta && f.cv && f.cv !== 'best' && !meta.cv_profiles.some(p => p.id === f.cv)) update({ cv: '' });
	}, [meta, f.cv, update]);

	return (
		<search className='grid gap-2.5 pt-4 pb-1' aria-label='Wyszukiwanie i filtry ofert'>
			<p className='relative'>
				<Search className='pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground' />
				<Input
					id='q'
					type='search'
					className='h-10 bg-card pl-9'
					autoComplete='off'
					placeholder='Szukaj: stanowisko, firma, miasto, technologia…'
					value={q}
					onChange={e => setQ(e.target.value)}
					aria-label='Szukaj ofert'
				/>
			</p>

			<Row aria-label='Portale'>
				{meta?.sources.map(s => {
					const n = st?.by_source?.[s.key] ?? 0;
					if (!s.enabled && !n) return null;
					return (
						<Chip
							key={s.key}
							on={f.sources.includes(s.key)}
							onClick={() => update({ sources: toggle(f.sources, s.key) })}>
							{s.name}
							{n ? <span className='font-normal text-muted-foreground'>{n}</span> : null}
						</Chip>
					);
				})}
			</Row>

			<Row aria-label='Frazy'>
				{meta?.keywords.map(k => (
					<Chip key={k} on={f.keyword === k} onClick={() => update({ keyword: f.keyword === k ? null : k })}>
						{k}
					</Chip>
				))}
			</Row>

			<Row legend='Umowa'>
				{[...(meta?.contracts ?? []), ['none', 'brak info'] as [string, string]].map(([k, label]) => (
					<Chip
						key={k}
						on={f.contracts.includes(k)}
						onClick={() => update({ contracts: toggle(f.contracts, k) })}>
						{label}
					</Chip>
				))}
				<CheckField
					label='Ukryj tylko-B2B'
					title='Ukrywa oferty, w których jedyną formą współpracy jest B2B'
					checked={f.nob2b}
					onChange={nob2b => update({ nob2b })}
				/>
			</Row>

			<Row aria-label='Lokalizacja i poziom'>
				<VoivodeshipPicker filters={f} update={update} />
				<CheckField
					label={voiRemoteLabel}
					title='Przy wybranym województwie pokazuj też oferty, które da się robić zdalnie z Polski (bez zagranicznych)'
					checked={f.voiRemote}
					onChange={voiRemote => update({ voiRemote })}
				/>
				<Sep />
				<fieldset className='flex items-center gap-3' title='Maksymalny poziom stanowiska'>
					<legend className='float-left mr-3 text-sm font-semibold'>Poziom do</legend>
					<Slider
						className='w-28'
						min={1}
						max={3}
						step={1}
						value={[f.maxLevel]}
						onValueChange={([v]) => update({ maxLevel: v as MaxLevel })}
						aria-label='Maksymalny poziom'
					/>
					<output className='min-w-24 text-sm'>{LEVEL_TXT[f.maxLevel]}</output>
				</fieldset>
				<CheckField
					label='bez podanego poziomu'
					checked={f.levelUnknown}
					onChange={levelUnknown => update({ levelUnknown })}
				/>
				<Sep />
				<Select
					value={f.exp || ANY_EXP}
					onValueChange={v => update({ exp: (v === ANY_EXP ? '' : v) as ExpFilter })}>
					<SelectTrigger size='sm' aria-label='Wymagane doświadczenie' className='bg-card'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={ANY_EXP}>Doświadczenie: dowolne</SelectItem>
						{EXP_YEARS.map(n => (
							<SelectItem key={n} value={n}>
								{expLabel(n)}
							</SelectItem>
						))}
						<SelectItem value='unknown'>Doświadczenie: brak informacji</SelectItem>
					</SelectContent>
				</Select>
				<Select value={String(f.maxKm)} onValueChange={v => update({ maxKm: +v })}>
					<SelectTrigger size='sm' aria-label='Maksymalny dojazd' className='bg-card'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value='0'>{anyDistanceLabel}</SelectItem>
						{KM_OPTIONS.map(km => (
							<SelectItem key={km} value={String(km)}>
								Dojazd: do {km} km
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</Row>

			<Row aria-label='Pozostałe filtry i sortowanie'>
				<CheckField label='Zdalnie' checked={f.remote} onChange={remote => update({ remote })} />
				<CheckField
					label='Hybrydowo'
					title='Z „Zdalnie”: zdalne LUB hybrydowe'
					checked={f.hybrid}
					onChange={hybrid => update({ hybrid })}
				/>
				<CheckField
					label='Bez zagranicznych'
					title='Ukrywa oferty z lokalizacją tylko za granicą (np. „Zdalnie, Lisbon”)'
					checked={f.noAbroad}
					onChange={noAbroad => update({ noAbroad })}
				/>
				<CheckField label='Z widełkami' checked={f.salary} onChange={salary => update({ salary })} />
				{isAppliedTab && (
					<CheckField
						label={followupLabel}
						checked={f.followup}
						onChange={followup => update({ followup })}
					/>
				)}
				<CheckField
					label='Ukryj nieaktualne'
					title='Ukrywa oferty, które przy sprawdzaniu zwróciły 404 / przekierowanie / „oferta wygasła”'
					checked={f.hideDead}
					onChange={hideDead => update({ hideDead })}
				/>
				<Sep />
				<Select value={f.cv || NO_CV} onValueChange={v => update({ cv: v === NO_CV ? '' : v })}>
					<SelectTrigger size='sm' aria-label='Dopasowanie do CV' className='bg-card'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={NO_CV}>CV: bez dopasowania</SelectItem>
						<SelectItem value='best'>CV: najlepszy z moich profili</SelectItem>
						{meta?.cv_profiles.map(p => (
							<SelectItem key={p.id} value={p.id}>
								CV: {p.name}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<Select value={String(f.minFit)} onValueChange={v => update({ minFit: +v })} disabled={!f.cv}>
					<SelectTrigger size='sm' aria-label='Minimalne dopasowanie' className='bg-card'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value='0'>dowolne dopasowanie</SelectItem>
						{[40, 55, 70].map(n => (
							<SelectItem key={n} value={String(n)}>
								dopasowanie ≥ {n}%
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<Sep />
				<Select value={String(f.days)} onValueChange={v => update({ days: +v })}>
					<SelectTrigger size='sm' aria-label='Okres' className='bg-card'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value='0'>Dowolnie dawno</SelectItem>
						<SelectItem value='1'>Znalezione: 24 h</SelectItem>
						<SelectItem value='3'>Znalezione: 3 dni</SelectItem>
						<SelectItem value='7'>Znalezione: 7 dni</SelectItem>
						<SelectItem value='30'>Znalezione: 30 dni</SelectItem>
					</SelectContent>
				</Select>
				<Select value={f.sort} onValueChange={v => update({ sort: v as Sort })}>
					<SelectTrigger size='sm' aria-label='Sortowanie' className='bg-card'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value='newest'>Najnowsze</SelectItem>
						<SelectItem value='seen'>Ostatnio znalezione</SelectItem>
						<SelectItem value='fit'>Najlepsze dopasowanie do CV</SelectItem>
						<SelectItem value='salary'>Najwyższe widełki</SelectItem>
						<SelectItem value='company'>Firma A–Z</SelectItem>
						<SelectItem value='distance'>{nearestLabel}</SelectItem>
					</SelectContent>
				</Select>
				<Button variant='ghost' size='sm' onClick={clear}>
					<X /> wyczyść filtry
				</Button>
			</Row>
		</search>
	);
}

/** A filter group: <fieldset> with a visible name (legend) or a name for screen readers only. */
function Row({
	children,
	legend,
	'aria-label': label,
}: {
	children: ReactNode;
	legend?: string;
	'aria-label'?: string;
}) {
	return (
		<fieldset className='flex flex-wrap items-center gap-2' aria-label={legend ? undefined : label}>
			{legend && <legend className='float-left mr-2 text-sm font-semibold'>{legend}</legend>}
			{children}
		</fieldset>
	);
}

const Sep = () => <Separator orientation='vertical' className='mx-1 h-6!' />;

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
	return (
		<Toggle
			size='sm'
			variant='outline'
			pressed={on}
			onPressedChange={onClick}
			className='h-7 rounded-full bg-card px-3 data-[state=on]:border-primary data-[state=on]:bg-accent data-[state=on]:font-semibold'>
			{children}
		</Toggle>
	);
}
