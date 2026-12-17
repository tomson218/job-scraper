import { X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import { CheckField } from '@/shared/components/CheckField';
import { FilterRow } from '@/features/offers/components/FilterRow';
import { FilterSeparator } from '@/features/offers/components/FilterSeparator';
import { ReviewedFilter } from '@/features/offers/components/ReviewedFilter';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import type { Filters as F, Sort } from '@/features/offers/types/filters';
import type { FiltersUpdate } from '@/features/offers/types/ui';

interface Props {
	filters: F;
	update: FiltersUpdate;
	clear: () => void;
}

import type { TextKey } from '@/shared/i18n/dictionary';
import { t } from '@/shared/i18n/translate';

const NO_CV = 'none'; // Radix Select does not allow an empty value

const minFitOptions = () => [
	{ value: 0, label: t('any match') },
	...[40, 55, 70].map(percent => ({ value: percent, label: t('match ≥ {percent}%', { percent }) })),
];

const PERIOD_OPTIONS: { value: number; label: TextKey }[] = [
	{ value: 0, label: 'Any time' },
	{ value: 1, label: 'Found: 24 h' },
	{ value: 3, label: 'Found: 3 days' },
	{ value: 7, label: 'Found: 7 days' },
	{ value: 30, label: 'Found: 30 days' },
];

const SORT_OPTIONS: { value: Sort; label: TextKey }[] = [
	{ value: 'newest', label: 'Newest' },
	{ value: 'seen', label: 'Recently found' },
	{ value: 'fit', label: 'Best CV match' },
	{ value: 'salary', label: 'Highest salary' },
	{ value: 'company', label: 'Company A–Z' },
];

/** The last filter row: work mode, hiding, CV match, period, sorting and "clear". */
export function ViewFilters({ filters: f, update, clear }: Props) {
	const { data: meta } = useMeta();
	const isAppliedTab = f.status === 'applied';
	const isRemoteTab = f.status === 'remote';
	const followupLabel = t('Waiting for a follow-up (> {count} days)', { count: meta?.followup_days ?? 14 });
	const nearestLabel = t('Nearest (drive from {home})', { home: meta?.home ?? 'Jędrzejów' });
	const sortOptions = [
		...SORT_OPTIONS.map(o => ({ ...o, label: t(o.label) })),
		{ value: 'distance' as Sort, label: nearestLabel },
	];

	const handleRemoteChange = (remote: boolean) => update({ remote });
	const handleHybridChange = (hybrid: boolean) => update({ hybrid });
	const handleNoAbroadChange = (noAbroad: boolean) => update({ noAbroad });
	const handleSalaryChange = (salary: boolean) => update({ salary });
	const handleFollowupChange = (followup: boolean) => update({ followup });
	const handleHideAppliedChange = (hideApplied: boolean) => update({ hideApplied });
	const handleHideDeadChange = (hideDead: boolean) => update({ hideDead });
	const handleCvChange = (value: string) => update({ cv: value === NO_CV ? '' : value });
	const handleMinFitChange = (value: string) => update({ minFit: Number(value) });
	const handleDaysChange = (value: string) => update({ days: Number(value) });
	const handleSortChange = (value: string) => update({ sort: value as Sort });

	return (
		<FilterRow legend={t('Other filters and sorting')} legendOnDesktop={false} collapse={false}>
			<CheckField label={t('Remote')} checked={f.remote} onChange={handleRemoteChange} />
			<CheckField
				label={t('Hybrid')}
				title={t('With "Remote": remote OR hybrid')}
				checked={f.hybrid}
				onChange={handleHybridChange}
			/>
			<CheckField
				label={t('No abroad-only')}
				title={t('Hides offers located only abroad (e.g. "Remote, Lisbon")')}
				checked={f.noAbroad}
				onChange={handleNoAbroadChange}
			/>
			<CheckField label={t('With salary')} checked={f.salary} onChange={handleSalaryChange} />
			{isAppliedTab && <CheckField label={followupLabel} checked={f.followup} onChange={handleFollowupChange} />}
			{isRemoteTab && (
				<CheckField
					label={t('Hide applied')}
					title={t('Leaves out offers you already applied to or have an interview for')}
					checked={f.hideApplied}
					onChange={handleHideAppliedChange}
				/>
			)}
			<CheckField
				label={t('Hide expired')}
				title={t('Hides offers whose check returned 404 / a redirect / "offer expired"')}
				checked={f.hideDead}
				onChange={handleHideDeadChange}
			/>
			<ReviewedFilter filters={f} update={update} />
			<FilterSeparator />
			<Select value={f.cv || NO_CV} onValueChange={handleCvChange}>
				<SelectTrigger size='sm' aria-label={t('CV match')} className='bg-card'>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					<SelectItem value={NO_CV}>{t('CV: no matching')}</SelectItem>
					<SelectItem value='best'>{t('CV: best of my profiles')}</SelectItem>
					{meta?.cv_profiles.map(p => (
						<SelectItem key={p.id} value={p.id}>
							{t('CV: {name}', { name: p.name })}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			<Select value={String(f.minFit)} onValueChange={handleMinFitChange} disabled={!f.cv}>
				<SelectTrigger size='sm' aria-label={t('Minimum match')} className='bg-card'>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{minFitOptions().map(({ value, label }) => (
						<SelectItem key={value} value={String(value)}>
							{label}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			<FilterSeparator />
			<Select value={String(f.days)} onValueChange={handleDaysChange}>
				<SelectTrigger size='sm' aria-label={t('Period')} className='bg-card'>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{PERIOD_OPTIONS.map(({ value, label }) => (
						<SelectItem key={value} value={String(value)}>
							{t(label)}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			<Select value={f.sort} onValueChange={handleSortChange}>
				<SelectTrigger size='sm' aria-label={t('Sorting')} className='bg-card'>
					<SelectValue />
				</SelectTrigger>
				<SelectContent>
					{sortOptions.map(({ value, label }) => (
						<SelectItem key={value} value={value}>
							{label}
						</SelectItem>
					))}
				</SelectContent>
			</Select>
			<Button variant='ghost' size='sm' onClick={clear}>
				<X /> {t('clear filters')}
			</Button>
		</FilterRow>
	);
}
