import { FilterRow } from '@/features/offers/components/FilterRow';
import { FilterChip } from '@/features/offers/components/FilterChip';
import type { Filters as F } from '@/features/offers/types/filters';
import type { FiltersUpdate } from '@/features/offers/types/ui';
import { t } from '@/shared/translations/translate';

/** The "Work mode" filter row: remote, hybrid (both = remote OR hybrid) and leaving out abroad-only offers. */
export function WorkModeFilters({ filters: f, update }: { filters: F; update: FiltersUpdate }) {
	return (
		<FilterRow legend={t('Work mode')}>
			<FilterChip on={f.remote} onClick={() => update({ remote: !f.remote })}>
				{t('Remote')}
			</FilterChip>
			<FilterChip
				on={f.hybrid}
				title={t('With "Remote": remote OR hybrid')}
				onClick={() => update({ hybrid: !f.hybrid })}>
				{t('Hybrid')}
			</FilterChip>
			<FilterChip
				on={f.noAbroad}
				title={t('Hides offers located only abroad (e.g. "Remote, Lisbon")')}
				onClick={() => update({ noAbroad: !f.noAbroad })}>
				{t('No abroad-only')}
			</FilterChip>
		</FilterRow>
	);
}
