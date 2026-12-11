import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import { isContractTag, salaryLabel } from '@/features/offers/lib/format';

// toLocaleString("pl-PL") uses a non-breaking space as the thousands separator
const nb = (s: string) => s.replace(/\u00a0|\u202f/g, ' ');

describe('salaryLabel', () => {
	it('monthly salary range', () => {
		const l = salaryLabel(
			makeOffer({
				salary_month_min: 10000,
				salary_month_max: 14000,
				salary_currency: 'PLN',
				salary_period: 'month',
			}),
		);

		const result = { main: nb(l.main), orig: l.orig };
		const expected = { main: '10,000–14,000 PLN/month', orig: '' };

		expect(result).toEqual(expected);
	});

	it('a single amount when min = max (thousands separated with a comma)', () => {
		const result = [
			nb(salaryLabel(makeOffer({ salary_month_min: 8000, salary_month_max: 8000 })).main),
			nb(salaryLabel(makeOffer({ salary_month_min: 12000, salary_month_max: 12000 })).main),
		];
		const expected = ['8,000 PLN/month', '12,000 PLN/month'];

		expect(result).toEqual(expected);
	});

	it('converted from hourly: the ≈ sign and the original in the tooltip', () => {
		const l = salaryLabel(
			makeOffer({
				salary_month_min: 16800,
				salary_month_max: 25200,
				salary_currency: 'PLN',
				salary_period: 'hour',
				salary_text: '100–150 PLN/h',
			}),
		);

		const result = { main: nb(l.main), orig: l.orig };
		const expected = { main: ' ≈16,800–25,200 PLN/month', orig: '100–150 PLN/h' };

		expect(result).toEqual(expected);
	});

	it('no numbers -> the text from the job board or empty', () => {
		const result = [salaryLabel(makeOffer({ salary_text: 'do negocjacji' })).main, salaryLabel(makeOffer()).main];
		const expected = ['do negocjacji', ''];

		expect(result).toEqual(expected);
	});
});

describe('isContractTag', () => {
	it.each(['UoP', 'b2b', 'umowa o pracę', 'Kontrakt B2B', ' zlecenie ', 'staż', 'MANDATE_CONTRACT'])(
		'%s is a contract type',
		t => {
			const result = isContractTag(t);
			const expected = true;

			expect(result).toBe(expected);
		},
	);
	it.each(['Python', 'SQL', 'umowa', 'B2B Sales'])('%s is not a contract type', t => {
		const result = isContractTag(t);
		const expected = false;

		expect(result).toBe(expected);
	});
});
