import { countWithShare } from '@/features/applications/lib/share';
import type { ApplicationGroup } from '@/features/applications/types/applicationStats';

import type { TextKey } from '@/shared/translations/dictionary';
import { t } from '@/shared/translations/translate';

const COLUMNS: TextKey[] = ['Applications', 'Reply', 'Interview', 'Rejected', 'Waiting'];

function GroupRow({ group }: { group: ApplicationGroup }) {
	const total = group.applications;
	const replies = countWithShare(group.replies, total);
	const interviews = countWithShare(group.interviews, total);
	const rejections = countWithShare(group.rejections, total);
	const waiting = countWithShare(group.waiting, total);
	return (
		<tr>
			<th scope='row'>{group.name}</th>
			<td className='num'>{total}</td>
			<td className='num'>{replies}</td>
			<td className='num'>{interviews}</td>
			<td className='num'>{rejections}</td>
			<td className='num'>{waiting}</td>
		</tr>
	);
}

/** Outcomes of the applications, one row per job board or CV profile. */
export function ApplicationTable({ title, groups }: { title: string; groups: ApplicationGroup[] }) {
	return (
		<table className='data-table'>
			<caption>{title}</caption>
			<thead>
				<tr>
					<th scope='col'>{t('Name')}</th>
					{COLUMNS.map(column => (
						<th key={column} scope='col' className='num'>
							{t(column)}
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
