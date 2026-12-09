import { PageState } from '@/shared/components/Page';
import { useSalaries } from '@/features/market/api/queries/useSalaries';
import type { Salaries, SalaryRow } from '@/features/market/types/salaries';

function Row({ row }: { row: SalaryRow }) {
	const typical = row.typical.toLocaleString('en-GB');
	return (
		<tr className='border-b'>
			<th scope='row' className='py-1.5 pr-3 text-left font-medium'>
				{row.group}
			</th>
			<td className='py-1.5 pr-3'>{row.region}</td>
			<td className='py-1.5 pr-3 text-right tabular-nums'>{typical} PLN</td>
			<td className='py-1.5 text-right tabular-nums'>{row.count}</td>
		</tr>
	);
}

function emptyText({ groups, min_offers }: Salaries): string {
	if (groups === 0) return 'Add job title groups in Settings to compare salaries.';
	return `No group has ${min_offers} offers with a salary in PLN yet.`;
}

function SalaryTable({ salaries }: { salaries: Salaries }) {
	const { rows } = salaries;
	if (rows.length === 0) {
		const text = emptyText(salaries);
		return <p className='text-muted-foreground'>{text}</p>;
	}
	return (
		<table className='w-full text-sm' aria-label='Typical pay'>
			<thead>
				<tr className='border-b text-xs text-muted-foreground'>
					<th scope='col' className='py-1.5 pr-3 text-left font-normal'>
						Job title group
					</th>
					<th scope='col' className='py-1.5 pr-3 text-left font-normal'>
						Region
					</th>
					<th scope='col' className='py-1.5 pr-3 text-right font-normal'>
						Typical per month
					</th>
					<th scope='col' className='py-1.5 text-right font-normal'>
						Offers
					</th>
				</tr>
			</thead>
			<tbody>
				{rows.map(row => (
					<Row key={`${row.group}|${row.region}`} row={row} />
				))}
			</tbody>
		</table>
	);
}

/** Typical pay per job title group and region (the filters above do not apply here). */
export function SalarySection() {
	const salaries = useSalaries();
	return (
		<section className='grid gap-2 pt-6' aria-labelledby='salaries-heading'>
			<h3 id='salaries-heading' className='font-semibold'>
				Typical pay
			</h3>
			<p className='text-sm text-muted-foreground'>
				Median of the monthly PLN salaries of all offers in the database. All levels and contract types together
				– the filters above do not apply.
			</p>
			{salaries.data ? <SalaryTable salaries={salaries.data} /> : <PageState error={salaries.error} />}
		</section>
	);
}
