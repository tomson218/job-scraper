// The one-line summary of a folded rule: every condition in a few words.
import { describe, expect, it } from 'vitest';
import { describeWhen } from '@/features/rules/lib/ruleSummary';
import { makeMeta } from '@/test/fixtures';

describe('describeWhen – summary of the rule conditions', () => {
	it('a rule without conditions has no summary items', () => {
		const result = describeWhen({}, makeMeta());
		const expected: string[] = [];

		expect(result).toEqual(expected);
	});

	it('the location conditions are one item joined with "or", with region names', () => {
		const result = describeWhen({ remote: true, voi: ['malopolskie'], max_km: 40 }, makeMeta());
		const expected = ['remote from Poland or Commute: up to 40 km or małopolskie'];

		expect(result).toEqual(expected);
	});

	it('job categories show their names, a subcategory with its category', () => {
		const result = describeWhen({ categories: ['warehouse', 'backend.python'] }, makeMeta());
		const expected = ['Category: Warehouse & Logistics, Backend › Python'];

		expect(result).toEqual(expected);
	});

	it('list conditions show their labels', () => {
		const when = { english: ['b', 'none'], employment: ['part'], contract_only: ['b2b'], levels: ['junior'] };

		const result = describeWhen(when, makeMeta());
		const expected = [
			'English: B1–B2, not stated',
			'Working time: Part-time',
			'Contract only: B2B',
			'Level: Junior',
		];

		expect(result).toEqual(expected);
	});

	it('abroad, experience, text and salary conditions', () => {
		const when = { abroad_remote: true, max_years: 2, title_any: ['data'], min_salary: 9000 };

		const result = describeWhen(when, makeMeta());
		const expected = [
			'remote from abroad only',
			'Experience: up to 2 years',
			'title contains data',
			'salary from 9000 PLN/month',
		];

		expect(result).toEqual(expected);
	});
});
