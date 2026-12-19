import { describe, expect, it } from 'vitest';
import { changedFields, formProblem, hasChanges, toForm } from '@/features/offers/lib/offerEdit';
import { makeOffer } from '@/test/fixtures';

const offer = makeOffer({
	title: 'Analityk',
	company: 'Alfa',
	location: 'Kielce',
	level: 'junior',
	salary_min: 8000,
	salary_max: null,
	salary_currency: 'PLN',
	salary_period: 'month',
});

describe('offerEdit – the admin’s "Edit offer" form', () => {
	it('shows the offer as form text', () => {
		const result = toForm(offer);
		const expected = {
			title: 'Analityk',
			company: 'Alfa',
			location: 'Kielce',
			level: 'junior',
			salary_min: '8000',
			salary_max: '',
			salary_currency: 'PLN',
			salary_period: 'month',
		};

		expect(result).toEqual(expected);
	});

	it('sends only the changed fields, trimmed, with amounts as numbers', () => {
		const form = { ...toForm(offer), title: '  Data Analyst ', salary_max: '12000,5', company: 'Alfa ' };

		const result = changedFields(form, offer);
		const expected = { title: 'Data Analyst', salary_max: 12000.5 };

		expect(result).toEqual(expected);
	});

	it('an emptied amount is sent as null', () => {
		const result = changedFields({ ...toForm(offer), salary_min: '' }, offer);
		const expected = { salary_min: null };

		expect(result).toEqual(expected);
	});

	it('an untouched form has no changes', () => {
		const result = hasChanges(changedFields(toForm(offer), offer));
		const expected = false;

		expect(result).toBe(expected);
	});

	it('names what blocks saving: empty title, bad amount, reversed range', () => {
		const base = toForm(offer);

		const result = [
			formProblem({ ...base, title: ' ' }),
			formProblem({ ...base, salary_min: 'abc' }),
			formProblem({ ...base, salary_min: '-5' }),
			formProblem({ ...base, salary_max: '5000' }),
			formProblem(base),
		];
		const expected = ['title', 'amount', 'amount', 'range', null];

		expect(result).toEqual(expected);
	});
});
