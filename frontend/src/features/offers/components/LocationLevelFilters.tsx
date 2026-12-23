import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { Slider } from '@/shared/components/ui/slider';
import { CheckField } from '@/shared/components/CheckField';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import { FilterRow } from '@/features/offers/components/FilterRow';
import { FilterSeparator } from '@/features/offers/components/FilterSeparator';
import { VoivodeshipPicker } from '@/features/offers/components/VoivodeshipPicker';
import { LEVEL_TXT } from '@/features/offers/lib/format';
import type { ExpFilter, Filters as F, MaxLevel } from '@/features/offers/types/filters';
import type { FiltersUpdate } from '@/features/offers/types/ui';
import { t } from '@/shared/translations/translate';

const ANY_EXP = 'any';
const EXP_YEARS = ['1', '2', '3', '5'] as const;
const KM_OPTIONS = [20, 40, 60, 80, 120, 200] as const;
const MINUTE_OPTIONS = [15, 30, 45, 60, 90] as const;
const expLabel = (years: (typeof EXP_YEARS)[number]) =>
	t('Experience: up to {count} year|Experience: up to {count} years', { count: Number(years) });

/** Two filter rows: "Location" (region, remote from Poland, commute distance and drive time) and "Level" (level, required experience). */
export function LocationLevelFilters({ filters: f, update }: { filters: F; update: FiltersUpdate }) {
	const { data: meta } = useMeta();
	const voiRemoteLabel = t('+ remote from Poland ({count})', { count: meta?.stats?.remote ?? 0 });
	const home = meta?.home ?? 'Jędrzejów';
	const anyDistanceLabel = t('Commute from {home}: any', { home });

	return (
		<>
			<FilterRow legend={t('Location')} collapse={false}>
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
			<FilterRow legend={t('Level')} collapse={false}>
				<fieldset className='flex items-center gap-3' title={t('Maximum position level')}>
					<legend className='float-left mr-3 text-sm'>{t('up to')}</legend>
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
			</FilterRow>
		</>
	);
}
