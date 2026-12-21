import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/components/ui/select';
import type { Filters, ReviewedFilter as Reviewed } from '@/features/offers/types/filters';
import type { FiltersUpdate } from '@/features/offers/types/ui';

import type { TextKey } from '@/shared/translations/dictionary';
import { t } from '@/shared/translations/translate';

const ANY = 'any'; // Radix Select does not allow an empty value

const OPTIONS: { value: string; label: TextKey }[] = [
	{ value: ANY, label: 'Note: any' },
	{ value: '1', label: 'Note: reviewed' },
	{ value: '0', label: 'Note: not reviewed' },
];

const toValue = (reviewed: Reviewed) => reviewed || ANY;
const fromValue = (value: string) => (value === ANY ? '' : value) as Reviewed;

/** Offers marked "Reviewed" in their note: any / only those / without them. */
export function ReviewedFilter({ filters, update }: { filters: Filters; update: FiltersUpdate }) {
	const handleReviewedChange = (value: string) => update({ reviewed: fromValue(value) });

	return (
		<Select value={toValue(filters.reviewed)} onValueChange={handleReviewedChange}>
			<SelectTrigger
				size='sm'
				aria-label={t('Note "Reviewed"')}
				className='bg-card'
				title={t('Offers whose note says "Reviewed" (or "Przejrzane")')}>
				<SelectValue />
			</SelectTrigger>
			<SelectContent>
				{OPTIONS.map(({ value, label }) => (
					<SelectItem key={value} value={value}>
						{t(label)}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}
