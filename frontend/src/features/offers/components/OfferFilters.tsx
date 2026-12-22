import { useEffect, useId, useState } from 'react';
import { ChevronDown, Search, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { CheckField } from '@/shared/components/CheckField';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import type { Filters as F } from '@/features/offers/types/filters';
import type { FiltersUpdate } from '@/features/offers/types/ui';
import { toggle } from '@/shared/common/toggle';
import { countActiveFilters } from '@/features/offers/filters/model';
import { readPanelOpen, storePanelOpen } from '@/features/offers/filters/panelOpen';
import { cn } from '@/shared/lib/utils';

import { FilterRow } from '@/features/offers/components/FilterRow';
import { FilterChip } from '@/features/offers/components/FilterChip';
import { ViewFilters } from '@/features/offers/components/ViewFilters';
import { LocationLevelFilters } from '@/features/offers/components/LocationLevelFilters';
import { SkillsFilter } from '@/features/offers/components/SkillsFilter';
import { WorkModeFilters } from '@/features/offers/components/WorkModeFilters';

import type { TextKey } from '@/shared/translations/dictionary';
import { label as tl, t } from '@/shared/translations/translate';

interface Props {
	filters: F;
	update: FiltersUpdate;
	clear: () => void;
}

/** [value, label] of the English level chips; several chips = a range, e.g. B1–B2 + C1–C2 */
const ENGLISH_OPTIONS: [string, TextKey][] = [
	['a', 'A1–A2'],
	['b', 'B1–B2'],
	['c', 'C1–C2'],
	['none', 'not stated'],
];
/** The search box and all filters of the offer list. */
export function OfferFilters({ filters: f, update, clear }: Props) {
	const { data: meta } = useMeta();
	const st = meta?.stats;

	// the filters fold into a panel opened with the "Filters" button (closed at first, then as it was left), so the
	// list starts near the top instead of under ten rows of chips
	const panelId = useId();
	const [panelOpen, setPanelOpen] = useState(readPanelOpen);
	const togglePanel = () => {
		storePanelOpen(!panelOpen);
		setPanelOpen(!panelOpen);
	};
	const panelClass = panelOpen ? 'grid' : 'hidden';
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
		<search
			className='grid gap-2.5 pt-4 pb-1 md:grid-cols-[minmax(0,1fr)_auto]'
			aria-label={t('Offer search and filters')}>
			<p className='relative'>
				<Search className='pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground' />
				<Input
					id='q'
					type='search'
					className='h-10 bg-card pl-9'
					autoComplete='off'
					placeholder={t('Search: title, company, city, skill…')}
					value={searchText}
					onChange={e => setSearchText(e.target.value)}
					aria-label={t('Search offers')}
				/>
			</p>

			<Button
				variant='outline'
				className='bg-card md:h-10'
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

			<section
				id={panelId}
				aria-label={t('Filters')}
				className={cn('gap-3 md:col-span-2 md:gap-2.5', panelClass)}>
				<FilterRow legend={t('Job boards')}>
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

				<FilterRow legend={t('Phrases')}>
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

				<WorkModeFilters filters={f} update={update} />

				<LocationLevelFilters filters={f} update={update} />

				<SkillsFilter filters={f} update={update} />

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
