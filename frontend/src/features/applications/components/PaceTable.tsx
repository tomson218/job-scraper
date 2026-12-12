import type { PaceBucket, PacePeriod } from '@/features/applications/types/pace';

const COLUMNS: [keyof Omit<PaceBucket, 'start'>, string][] = [
	['new', 'New offers'],
	['remote', 'Remote'],
	['interesting', 'Interesting'],
	['starred', 'Starred'],
	['applied', 'Applied'],
];

const FIRST_COLUMN: Record<PacePeriod, string> = { day: 'Day', week: 'Week from', month: 'Month' };

const bucketName = (start: string, period: PacePeriod) => (period === 'month' ? start.slice(0, 7) : start);

/** Counters per bucket, the newest first. */
export function PaceTable({ buckets, period }: { buckets: PaceBucket[]; period: PacePeriod }) {
	const newestFirst = [...buckets].reverse();
	return (
		<table className='data-table'>
			<caption>Per {period}</caption>
			<thead>
				<tr>
					<th scope='col'>{FIRST_COLUMN[period]}</th>
					{COLUMNS.map(([key, label]) => (
						<th key={key} scope='col' className='num'>
							{label}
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
