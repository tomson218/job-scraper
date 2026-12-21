import { useState } from 'react';
import { Field } from '@/shared/components/FormParts';
import { OptionSelect } from '@/shared/components/OptionSelect';
import type { TextKey } from '@/shared/translations/dictionary';
import { PageState } from '@/shared/components/Page';
import { usePace } from '@/features/applications/api/queries/usePace';
import { PaceTable } from '@/features/applications/components/PaceTable';
import { TodayGoal } from '@/features/applications/components/TodayGoal';
import type { PacePeriod } from '@/features/applications/types/pace';
import { t } from '@/shared/translations/translate';

const PERIODS: [PacePeriod, TextKey][] = [
	['day', 'per day'],
	['week', 'per week'],
	['month', 'per month'],
];

/** Pace: today's goal and what came in / what was done per day, week or month. */
export function PaceSection() {
	const [period, setPeriod] = useState<PacePeriod>('day');
	const pace = usePace(period);
	return (
		<section className='stack' aria-labelledby='pace-heading'>
			<h2 id='pace-heading' className='text-lg font-semibold'>
				{t('Pace')}
			</h2>
			{pace.data ? (
				<>
					<TodayGoal key={pace.data.today.goal} pace={pace.data} />
					<fieldset className='field-row'>
						<Field label={t('Show')}>
							<OptionSelect
								label={t('Show')}
								value={period}
								options={PERIODS.map(([value, label]) => ({ value, label: t(label) }))}
								onChange={value => setPeriod(value as PacePeriod)}
							/>
						</Field>
					</fieldset>
					<PaceTable buckets={pace.data.buckets} period={pace.data.period} />
				</>
			) : (
				<PageState error={pace.error} />
			)}
		</section>
	);
}
