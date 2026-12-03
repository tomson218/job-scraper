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

const NO_CV = 'none'; // Radix Select does not allow an empty value

/** The last filter row: work mode, hiding, CV match, period, sorting and "clear". */
export function ViewFilters({ filters: f, update, clear }: Props) {
	const { data: meta } = useMeta();
	const isAppliedTab = f.status === 'applied';
	const isRemoteTab = f.status === 'remote';
	const followupLabel = `Waiting for a follow-up (> ${meta?.followup_days ?? 14} days)`;
	const nearestLabel = `Nearest (drive from ${meta?.home ?? 'Jędrzejów'})`;
	return (
		<FilterRow aria-label='Other filters and sorting'>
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
				<CheckField label={followupLabel} checked={f.followup} onChange={followup => update({ followup })} />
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
			<FilterSeparator />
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
			<FilterSeparator />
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
		</FilterRow>
	);
}
