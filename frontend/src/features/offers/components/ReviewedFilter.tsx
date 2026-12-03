import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import type { Filters, ReviewedFilter as Reviewed } from '@/features/offers/types/filters';
import type { FiltersUpdate } from '@/features/offers/types/ui';

const ANY = 'any'; // Radix Select does not allow an empty value

const toValue = (reviewed: Reviewed) => reviewed || ANY;
const fromValue = (value: string) => (value === ANY ? '' : value) as Reviewed;

/** Offers marked "Reviewed" in their note: any / only those / without them. */
export function ReviewedFilter({ filters, update }: { filters: Filters; update: FiltersUpdate }) {
	return (
		<Select value={toValue(filters.reviewed)} onValueChange={v => update({ reviewed: fromValue(v) })}>
			<SelectTrigger
				size='sm'
				aria-label='Note "Reviewed"'
				className='bg-card'
				title='Offers whose note says "Reviewed" (or "Przejrzane")'>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				<SelectItem value={ANY}>Note: any</SelectItem>
				<SelectItem value='1'>Note: reviewed</SelectItem>
				<SelectItem value='0'>Note: not reviewed</SelectItem>
			</SelectContent>
		</Select>
	);
}
