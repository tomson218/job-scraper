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
import { toggle } from '@/shared/common/toggle';
import { VoivodeshipPicker } from '@/features/offers/components/VoivodeshipPicker';
import { ReviewedFilter } from '@/features/offers/components/ReviewedFilter';

interface Props {
	filters: F;
	update: FiltersUpdate;
	clear: () => void;
}

const NO_CV = 'none'; // Radix Select does not allow an empty value
const ANY_EXP = 'any';
const EXP_YEARS = ['1', '2', '3', '5'] as const;
const KM_OPTIONS = [20, 40, 60, 80, 120, 200] as const;
const expLabel = (n: (typeof EXP_YEARS)[number]) => `Experience: up to ${n} ${n === '1' ? 'year' : 'years'}`;

/** The search box and all filters of the offer list. */
export function OfferFilters({ filters: f, update, clear }: Props) {
	const { data: meta } = useMeta();
	const st = meta?.stats;
	const isAppliedTab = f.status === 'applied';
	const isRemoteTab = f.status === 'remote';
	const followupLabel = `Waiting for a follow-up (> ${meta?.followup_days ?? 14} days)`;
	const voiRemoteLabel = `+ remote from Poland (${st?.remote ?? 0})`;
	const home = meta?.home ?? 'Jędrzejów';
	const anyDistanceLabel = `Commute from ${home}: any`;
	const nearestLabel = `Nearest (drive from ${home})`;

	// search box debounced by 250 ms
	const [q, setQ] = useState<F['q']>(f.q);
	// the address changed (Back button, "clear") -> show its phrase
	const [urlQ, setUrlQ] = useState<F['q']>(f.q);
	if (f.q !== urlQ) {
		setUrlQ(f.q);
		setQ(f.q);
	}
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
		<search className='grid gap-2.5 pt-4 pb-1' aria-label='Offer search and filters'>
			<p className='relative'>
				<Search className='pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground' />
				<Input
					id='q'
					type='search'
					className='h-10 bg-card pl-9'
					autoComplete='off'
					placeholder='Search: job title, company, city, technology…'
					value={q}
					onChange={e => setQ(e.target.value)}
					aria-label='Search offers'
				/>
			</p>

			<Row aria-label='Job boards'>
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

			<Row aria-label='Phrases'>
				{meta?.keywords.map(k => (
					<Chip key={k} on={f.keyword === k} onClick={() => update({ keyword: f.keyword === k ? null : k })}>
						{k}
					</Chip>
				))}
			</Row>

			<Row legend='Contract'>
				{[...(meta?.contracts ?? []), ['none', 'no info'] as [string, string]].map(([k, label]) => (
					<Chip
						key={k}
						on={f.contracts.includes(k)}
						onClick={() => update({ contracts: toggle(f.contracts, k) })}>
						{label}
					</Chip>
				))}
				<CheckField
					label='Hide B2B-only'
					title='Hides offers where B2B is the only contract type'
					checked={f.nob2b}
					onChange={nob2b => update({ nob2b })}
				/>
			</Row>

			<Row aria-label='Location and level'>
				<VoivodeshipPicker filters={f} update={update} />
				<CheckField
					label={voiRemoteLabel}
					title='With a region selected, also show offers that can be done remotely from Poland (not abroad-only ones)'
					checked={f.voiRemote}
					onChange={voiRemote => update({ voiRemote })}
				/>
				<Sep />
				<fieldset className='flex items-center gap-3' title='Maximum position level'>
					<legend className='float-left mr-3 text-sm font-semibold'>Level up to</legend>
					<Slider
						className='w-28'
						min={1}
						max={3}
						step={1}
						value={[f.maxLevel]}
						onValueChange={([v]) => update({ maxLevel: v as MaxLevel })}
						aria-label='Maximum level'
					/>
					<output className='min-w-24 text-sm'>{LEVEL_TXT[f.maxLevel]}</output>
				</fieldset>
				<CheckField
					label='without a stated level'
					checked={f.levelUnknown}
					onChange={levelUnknown => update({ levelUnknown })}
				/>
				<Sep />
				<Select
					value={f.exp || ANY_EXP}
					onValueChange={v => update({ exp: (v === ANY_EXP ? '' : v) as ExpFilter })}>
					<SelectTrigger size='sm' aria-label='Required experience' className='bg-card'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={ANY_EXP}>Experience: any</SelectItem>
						{EXP_YEARS.map(n => (
							<SelectItem key={n} value={n}>
								{expLabel(n)}
							</SelectItem>
						))}
						<SelectItem value='unknown'>Experience: not stated</SelectItem>
					</SelectContent>
				</Select>
				<Select value={String(f.maxKm)} onValueChange={v => update({ maxKm: +v })}>
					<SelectTrigger size='sm' aria-label='Maximum commute' className='bg-card'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value='0'>{anyDistanceLabel}</SelectItem>
						{KM_OPTIONS.map(km => (
							<SelectItem key={km} value={String(km)}>
								Commute: up to {km} km
							</SelectItem>
						))}
					</SelectContent>
				</Select>
			</Row>

			<Row aria-label='Other filters and sorting'>
				<CheckField label='Remote' checked={f.remote} onChange={remote => update({ remote })} />
				<CheckField
					label='Hybrid'
					title='With "Remote": remote OR hybrid'
					checked={f.hybrid}
					onChange={hybrid => update({ hybrid })}
				/>
				<CheckField
					label='No abroad-only'
					title='Hides offers located only abroad (e.g. "Remote, Lisbon")'
					checked={f.noAbroad}
					onChange={noAbroad => update({ noAbroad })}
				/>
				<CheckField label='With salary' checked={f.salary} onChange={salary => update({ salary })} />
				{isAppliedTab && (
					<CheckField
						label={followupLabel}
						checked={f.followup}
						onChange={followup => update({ followup })}
					/>
				)}
				{isRemoteTab && (
					<CheckField
						label='Hide applied'
						title='Leaves out offers you already applied to or have an interview for'
						checked={f.hideApplied}
						onChange={hideApplied => update({ hideApplied })}
					/>
				)}
				<CheckField
					label='Hide expired'
					title='Hides offers whose check returned 404 / a redirect / "offer expired"'
					checked={f.hideDead}
					onChange={hideDead => update({ hideDead })}
				/>
				<ReviewedFilter filters={f} update={update} />
				<Sep />
				<Select value={f.cv || NO_CV} onValueChange={v => update({ cv: v === NO_CV ? '' : v })}>
					<SelectTrigger size='sm' aria-label='CV match' className='bg-card'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value={NO_CV}>CV: no matching</SelectItem>
						<SelectItem value='best'>CV: best of my profiles</SelectItem>
						{meta?.cv_profiles.map(p => (
							<SelectItem key={p.id} value={p.id}>
								CV: {p.name}
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<Select value={String(f.minFit)} onValueChange={v => update({ minFit: +v })} disabled={!f.cv}>
					<SelectTrigger size='sm' aria-label='Minimum match' className='bg-card'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value='0'>any match</SelectItem>
						{[40, 55, 70].map(n => (
							<SelectItem key={n} value={String(n)}>
								match ≥ {n}%
							</SelectItem>
						))}
					</SelectContent>
				</Select>
				<Sep />
				<Select value={String(f.days)} onValueChange={v => update({ days: +v })}>
					<SelectTrigger size='sm' aria-label='Period' className='bg-card'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value='0'>Any time</SelectItem>
						<SelectItem value='1'>Found: 24 h</SelectItem>
						<SelectItem value='3'>Found: 3 days</SelectItem>
						<SelectItem value='7'>Found: 7 days</SelectItem>
						<SelectItem value='30'>Found: 30 days</SelectItem>
					</SelectContent>
				</Select>
				<Select value={f.sort} onValueChange={v => update({ sort: v as Sort })}>
					<SelectTrigger size='sm' aria-label='Sorting' className='bg-card'>
						<SelectValue />
					</SelectTrigger>
					<SelectContent>
						<SelectItem value='newest'>Newest</SelectItem>
						<SelectItem value='seen'>Recently found</SelectItem>
						<SelectItem value='fit'>Best CV match</SelectItem>
						<SelectItem value='salary'>Highest salary</SelectItem>
						<SelectItem value='company'>Company A–Z</SelectItem>
						<SelectItem value='distance'>{nearestLabel}</SelectItem>
					</SelectContent>
				</Select>
				<Button variant='ghost' size='sm' onClick={clear}>
					<X /> clear filters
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
