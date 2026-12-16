import { describe, expect, it } from 'vitest';
import { addSkill, atLeastValues, skillChoices } from '@/features/offers/filters/skills';

describe('skills filter helpers', () => {
	it('chips are the CV skills, then the typed ones not among them', () => {
		const result = skillChoices(['Python', 'SQL'], ['sql', 'Airflow']);
		const expected = ['Python', 'SQL', 'Airflow'];

		expect(result).toEqual(expected);
	});

	it.each([
		{ typed: '  dbt ', expected: ['SQL', 'dbt'] },
		{ typed: 'sql', expected: ['SQL'] },
		{ typed: '   ', expected: ['SQL'] },
	])('adding "$typed" -> $expected', ({ typed, expected }) => {
		const result = addSkill(['SQL'], typed);

		expect(result).toEqual(expected);
	});

	it('"at least" goes from 1 to the number of chosen skills', () => {
		const result = atLeastValues(3);
		const expected = [1, 2, 3];

		expect(result).toEqual(expected);
	});
});
