import { countWithShare } from '@/features/applications/lib/share';
import type { ApplicationGroup } from '@/features/applications/types/applicationStats';

const COLUMNS = ['Applications', 'Reply', 'Interview', 'Rejected', 'Waiting'];

function GroupRow({ group }: { group: ApplicationGroup }) {
	const total = group.applications;
	const replies = countWithShare(group.replies, total);
	const interviews = countWithShare(group.interviews, total);
	const rejections = countWithShare(group.rejections, total);
	const waiting = countWithShare(group.waiting, total);
	return (
		<tr className='border-b'>
			<th scope='row' className='py-1.5 pr-3 text-left font-medium'>
				{group.name}
			</th>
			<td className='py-1.5 pr-3 text-right tabular-nums'>{total}</td>
			<td className='py-1.5 pr-3 text-right tabular-nums'>{replies}</td>
			<td className='py-1.5 pr-3 text-right tabular-nums'>{interviews}</td>
			<td className='py-1.5 pr-3 text-right tabular-nums'>{rejections}</td>
			<td className='py-1.5 text-right tabular-nums'>{waiting}</td>
		</tr>
	);
}

/** Outcomes of the applications, one row per job board or CV profile. */
export function ApplicationTable({ title, groups }: { title: string; groups: ApplicationGroup[] }) {
	return (
		<table className='w-full text-sm'>
			<caption className='py-2 text-left font-semibold'>{title}</caption>
			<thead>
				<tr className='border-b text-xs text-muted-foreground'>
					<th scope='col' className='py-1.5 pr-3 text-left font-normal'>
						Name
					</th>
					{COLUMNS.map(column => (
						<th key={column} scope='col' className='py-1.5 pr-3 text-right font-normal'>
							{column}
						</th>
					))}
				</tr>
			</thead>
			<tbody>
				{groups.map(group => (
					<GroupRow key={group.name} group={group} />
				))}
			</tbody>
		</table>
	);
}
