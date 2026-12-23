import type { PaceBucket, PacePeriod } from '@/features/applications/types/pace';

import type { TextKey } from '@/shared/translations/dictionary';
import { t } from '@/shared/translations/translate';

const COLUMNS: [keyof Omit<PaceBucket, 'start'>, TextKey][] = [
	['new', 'New offers'],
	['remote', 'Remote'],
	['interesting', 'Interesting'],
	['starred', 'Starred'],
	['applied', 'Applied'],
];

const FIRST_COLUMN: Record<PacePeriod, TextKey> = { day: 'Day', week: 'Week from', month: 'Month' };
const CAPTION: Record<PacePeriod, TextKey> = { day: 'Per day', week: 'Per week', month: 'Per month' };

const bucketName = (start: string, period: PacePeriod) => (period === 'month' ? start.slice(0, 7) : start);

/** Counters per bucket, the newest first. */
export function PaceTable({ buckets, period }: { buckets: PaceBucket[]; period: PacePeriod }) {
	const newestFirst = [...buckets].reverse();
	return (
		<table className='data-table'>
			<caption>{t(CAPTION[period])}</caption>
			<thead>
				<tr>
					<th scope='col'>{t(FIRST_COLUMN[period])}</th>
					{COLUMNS.map(([key, label]) => (
						<th key={key} scope='col' className='num'>
							{t(label)}
						</th>
					))}
				</tr>
			</thead>
			<tbody>
				{newestFirst.map(b => (
					<tr key={b.start}>
						<th scope='row'>{bucketName(b.start, period)}</th>
						{COLUMNS.map(([key]) => (
							<td key={key} className='num'>
								{b[key]}
							</td>
						))}
					</tr>
				))}
			</tbody>
		</table>
	);
}
