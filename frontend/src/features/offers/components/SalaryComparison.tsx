import { locale } from '@/shared/translations/language';
import { cn } from '@/shared/lib/utils';
import type { SalaryCompare } from '@/features/offers/types/salaryCompare';
import { label as tl, t } from '@/shared/translations/translate';

const VERDICT_CLASS: Record<SalaryCompare['verdict'], string> = {
	above: 'font-semibold text-emerald-700 dark:text-emerald-300',
	below: 'font-semibold text-warn',
	typical: 'text-muted-foreground',
};

function verdictText({ verdict, difference }: SalaryCompare): string {
	const percent = Math.abs(difference);
	if (verdict === 'above') return t('▲ {percent}% above typical', { percent });
	if (verdict === 'below') return t('▼ {percent}% below typical', { percent });
	return t('typical for the role');
}

/** "▲ 20% above typical" under the salary; the tooltip says what it was compared with. */
export function SalaryComparison({ compare }: { compare: SalaryCompare }) {
	const text = verdictText(compare);
	const typical = compare.typical.toLocaleString(locale());
	const basis = t('{group}, {region}: typically {typical} PLN/month ({count} offers)', {
		...compare,
		group: tl(compare.group),
		typical,
	});
	return (
		<span className={cn('text-xs', VERDICT_CLASS[compare.verdict])} title={basis}>
			{text}
		</span>
	);
}
