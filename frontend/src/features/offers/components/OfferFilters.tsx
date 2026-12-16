import { useEffect, useId, useState } from 'react';
import { ChevronDown, Search, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { Slider } from '@/shared/components/ui/slider';
import { CheckField } from '@/shared/components/CheckField';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import type { ExpFilter, Filters as F, MaxLevel } from '@/features/offers/types/filters';
import type { FiltersUpdate } from '@/features/offers/types/ui';
import { LEVEL_TXT } from '@/features/offers/lib/format';
import { toggle } from '@/shared/common/toggle';
import { countActiveFilters } from '@/features/offers/filters/model';
import { cn } from '@/shared/lib/utils';
import { VoivodeshipPicker } from '@/features/offers/components/VoivodeshipPicker';

import { FilterRow } from '@/features/offers/components/FilterRow';
import { FilterChip } from '@/features/offers/components/FilterChip';
import { FilterSeparator } from '@/features/offers/components/FilterSeparator';
import { ViewFilters } from '@/features/offers/components/ViewFilters';

import type { TextKey } from '@/shared/i18n/dictionary';
import { label as tl, t } from '@/shared/i18n/translate';

interface Props {
	filters: F;
	update: FiltersUpdate;
	clear: () => void;
}

const ANY_EXP = 'any';
const EXP_YEARS = ['1', '2', '3', '5'] as const;
const KM_OPTIONS = [20, 40, 60, 80, 120, 200] as const;
const MINUTE_OPTIONS = [15, 30, 45, 60, 90] as const;
/** [value, label] of the English level chips; several chips = a range, e.g. B1–B2 + C1–C2 */
const ENGLISH_OPTIONS: [string, TextKey][] = [
	['a', 'A1–A2'],
	['b', 'B1–B2'],
	['c', 'C1–C2'],
	['none', 'not stated'],
];
const expLabel = (years: (typeof EXP_YEARS)[number]) =>
	t('Experience: up to {count} year|Experience: up to {count} years', { count: Number(years) });

/** The search box and all filters of the offer list. */
export function OfferFilters({ filters: f, update, clear }: Props) {
	const { data: meta } = useMeta();
	const st = meta?.stats;
	const voiRemoteLabel = t('+ remote from Poland ({count})', { count: st?.remote ?? 0 });
	const home = meta?.home ?? 'Jędrzejów';
	const anyDistanceLabel = t('Commute from {home}: any', { home });

	// below md the filters fold into a panel opened with the "Filters" button
	const panelId = useId();
	const [panelOpen, setPanelOpen] = useState(false);
	const togglePanel = () => setPanelOpen(open => !open);
	const panelClass = panelOpen ? 'grid' : 'hidden md:grid';
	const chevronClass = cn('ml-auto transition-transform', panelOpen && 'rotate-180');
	const activeCount = countActiveFilters(f);
	const hasActive = activeCount > 0;

	// search box debounced by 250 ms
	const [searchText, setSearchText] = useState<F['q']>(f.q);
	// the address changed (Back button, "clear") -> show its phrase
	const [urlSearchText, setUrlSearchText] = useState<F['q']>(f.q);
	if (f.q !== urlSearchText) {
		setUrlSearchText(f.q);
		setSearchText(f.q);
	}
	useEffect(() => {
		if (searchText.trim() === f.q) return;
		const timer = setTimeout(() => update({ q: searchText.trim() }), 250);
		return () => clearTimeout(timer);
	}, [searchText, f.q, update]);

	// a CV profile that has disappeared from the settings
	useEffect(() => {
		if (meta && f.cv && f.cv !== 'best' && !meta.cv_profiles.some(p => p.id === f.cv)) update({ cv: '' });
	}, [meta, f.cv, update]);

	return (
		<search className='grid gap-2.5 pt-4 pb-1' aria-label={t('Offer search and filters')}>
			<p className='relative'>
				<Search className='pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground' />
				<Input
					id='q'
					type='search'
					className='h-10 bg-card pl-9'
					autoComplete='off'
					placeholder={t('Search: job title, company, city, technology…')}
					value={searchText}
					onChange={e => setSearchText(e.target.value)}
					aria-label={t('Search offers')}
				/>
			</p>

			<Button
				variant='outline'
				className='bg-card md:hidden'
				aria-expanded={panelOpen}
				aria-controls={panelId}
				onClick={togglePanel}>
				<SlidersHorizontal /> {t('Filters')}
				{hasActive && (
					<output className='rounded-full bg-primary px-1.5 text-xs text-primary-foreground tabular-nums'>
						{activeCount}
					</output>
				)}
				<ChevronDown className={chevronClass} />
			</Button>

			<section id={panelId} aria-label={t('Filters')} className={cn('gap-3 md:gap-2.5', panelClass)}>
				<FilterRow legend={t('Job boards')} legendOnDesktop={false}>
					{meta?.sources.map(s => {
						const offerCount = st?.by_source?.[s.key] ?? 0;
						if (!s.enabled && !offerCount) return null;
						return (
							<FilterChip
								key={s.key}
								on={f.sources.includes(s.key)}
								onClick={() => update({ sources: toggle(f.sources, s.key) })}>
								{s.name}
								{offerCount ? (
									<span className='font-normal text-muted-foreground'>{offerCount}</span>
								) : null}
							</FilterChip>
						);
					})}
				</FilterRow>

				<FilterRow legend={t('Phrases')} legendOnDesktop={false}>
					{meta?.keywords.map(k => (
						<FilterChip
							key={k}
							on={f.keyword === k}
							onClick={() => update({ keyword: f.keyword === k ? null : k })}>
							{k}
						</FilterChip>
					))}
				</FilterRow>

				<FilterRow legend={t('Contract')}>
					{[...(meta?.contracts ?? []), ['none', 'no info'] as [string, string]].map(([k, label]) => (
						<FilterChip
							key={k}
							on={f.contracts.includes(k)}
							onClick={() => update({ contracts: toggle(f.contracts, k) })}>
							{tl(label)}
						</FilterChip>
					))}
					<CheckField
						label={t('Hide B2B-only')}
						title={t('Hides offers where B2B is the only contract type')}
						checked={f.nob2b}
						onChange={nob2b => update({ nob2b })}
					/>
				</FilterRow>

				<FilterRow legend={t('Working time')}>
					{[...(meta?.employment_types ?? []), ['none', 'no info'] as [string, string]].map(([k, label]) => (
						<FilterChip
							key={k}
							on={f.employment.includes(k)}
							onClick={() => update({ employment: toggle(f.employment, k) })}>
							{tl(label)}
						</FilterChip>
					))}
				</FilterRow>

				<FilterRow legend={t('Location and level')} legendOnDesktop={false}>
					<VoivodeshipPicker filters={f} update={update} />
					<CheckField
						label={voiRemoteLabel}
						title={t(
							'With a region selected, also show offers that can be done remotely from Poland (not abroad-only ones)',
						)}
						checked={f.voiRemote}
						onChange={voiRemote => update({ voiRemote })}
					/>
					<FilterSeparator />
					<fieldset className='flex items-center gap-3' title={t('Maximum position level')}>
						<legend className='float-left mr-3 text-sm font-semibold'>{t('Level up to')}</legend>
						<Slider
							className='w-28'
							min={1}
							max={3}
							step={1}
							value={[f.maxLevel]}
							onValueChange={([v]) => update({ maxLevel: v as MaxLevel })}
							aria-label={t('Maximum level')}
						/>
						<output className='min-w-24 text-sm'>{t(LEVEL_TXT[f.maxLevel])}</output>
					</fieldset>
					<CheckField
						label={t('without a stated level')}
						checked={f.levelUnknown}
						onChange={levelUnknown => update({ levelUnknown })}
					/>
					<FilterSeparator />
					<Select
						value={f.exp || ANY_EXP}
						onValueChange={v => update({ exp: (v === ANY_EXP ? '' : v) as ExpFilter })}>
						<SelectTrigger size='sm' aria-label={t('Required experience')} className='bg-card'>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value={ANY_EXP}>{t('Experience: any')}</SelectItem>
							{EXP_YEARS.map(years => (
								<SelectItem key={years} value={years}>
									{expLabel(years)}
								</SelectItem>
							))}
							<SelectItem value='unknown'>{t('Experience: not stated')}</SelectItem>
						</SelectContent>
					</Select>
					<Select value={String(f.maxKm)} onValueChange={v => update({ maxKm: +v })}>
						<SelectTrigger size='sm' aria-label={t('Maximum commute')} className='bg-card'>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value='0'>{anyDistanceLabel}</SelectItem>
							{KM_OPTIONS.map(km => (
								<SelectItem key={km} value={String(km)}>
									{t('Commute: up to {km} km', { km })}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
					<Select value={String(f.maxMinutes)} onValueChange={v => update({ maxMinutes: +v })}>
						<SelectTrigger size='sm' aria-label={t('Maximum commute time')} className='bg-card'>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value='0'>{t('Drive time: any')}</SelectItem>
							{MINUTE_OPTIONS.map(minutes => (
								<SelectItem key={minutes} value={String(minutes)}>
									{t('Drive time: up to {minutes} min', { minutes })}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</FilterRow>

				<FilterRow legend={t('English')}>
					{ENGLISH_OPTIONS.map(([k, label]) => (
						<FilterChip
							key={k}
							on={f.english.includes(k)}
							onClick={() => update({ english: toggle(f.english, k) })}>
							{tl(label)}
						</FilterChip>
					))}
				</FilterRow>

				<ViewFilters filters={f} update={update} clear={clear} />
			</section>
		</search>
	);
}
