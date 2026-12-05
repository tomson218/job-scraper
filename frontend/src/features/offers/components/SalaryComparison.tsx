import { cn } from '@/shared/lib/utils';
import type { SalaryCompare } from '@/features/offers/types/salaryCompare';

const VERDICT_CLASS: Record<SalaryCompare['verdict'], string> = {
	above: 'font-semibold text-emerald-700 dark:text-emerald-300',
	below: 'font-semibold text-warn',
	typical: 'text-muted-foreground',
};

function verdictText({ verdict, difference }: SalaryCompare): string {
	const percent = Math.abs(difference);
	if (verdict === 'above') return `▲ ${percent}% above typical`;
	if (verdict === 'below') return `▼ ${percent}% below typical`;
	return 'typical pay';
}

/** "▲ 20% above typical" under the salary; the tooltip says what it was compared with. */
export function SalaryComparison({ compare }: { compare: SalaryCompare }) {
	const text = verdictText(compare);
	const typical = compare.typical.toLocaleString('en-GB');
	const basis = `${compare.group}, ${compare.region}: typically ${typical} PLN/month (${compare.count} offers)`;
	return (
		<span className={cn('text-xs', VERDICT_CLASS[compare.verdict])} title={basis}>
			{text}
		</span>
	);
}
