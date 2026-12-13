import { locale } from '@/shared/i18n/language';
import { PageState } from '@/shared/components/Page';
import { useSalaries } from '@/features/market/api/queries/useSalaries';
import type { Salaries, SalaryRow } from '@/features/market/types/salaries';
import { t } from '@/shared/i18n/translate';

function Row({ row }: { row: SalaryRow }) {
	const typical = row.typical.toLocaleString(locale());
	return (
		<tr>
			<th scope='row'>{row.group}</th>
			<td>{row.region}</td>
			<td className='num'>{typical} PLN</td>
			<td className='num'>{row.count}</td>
		</tr>
	);
}

function emptyText({ groups, min_offers }: Salaries): string {
	if (groups === 0) return t('Add job title groups in Settings to compare salaries.');
	return t('No group has {count} offers with a salary in PLN yet.', { count: min_offers });
}

function SalaryTable({ salaries }: { salaries: Salaries }) {
	const { rows } = salaries;
	if (rows.length === 0) {
		const text = emptyText(salaries);
		return <p className='text-muted-foreground'>{text}</p>;
	}
	return (
		<table className='data-table' aria-label={t('Typical pay')}>
			<thead>
				<tr>
					<th scope='col'>{t('Job title group')}</th>
					<th scope='col'>{t('Region')}</th>
					<th scope='col' className='num'>
						{t('Typical per month')}
					</th>
					<th scope='col' className='num'>
						{t('Offers')}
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
				{t('Typical pay')}
			</h3>
			<p className='text-subtle'>
				{t(
					'Median of the monthly PLN salaries of all offers in the database. All levels and contract types together – the filters above do not apply.',
				)}
			</p>
			{salaries.data ? <SalaryTable salaries={salaries.data} /> : <PageState error={salaries.error} />}
		</section>
	);
}
