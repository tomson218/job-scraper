import { describe, expect, it } from 'vitest';
import { fromRequirementsDraft, toAmount, toRequirementsDraft } from '@/features/requirements/model/draft';
import { makeRequirements } from '@/test/settingsFixtures';

describe('toAmount', () => {
	it.each([
		['9000', 9000],
		['9 000', 9000],
		['9000,5', 9000],
		['', null],
		['abc', null],
		['-5', null],
		['0', null],
	])('"%s" -> %s', (text, expected) => {
		const result = toAmount(text);

		expect(result).toBe(expected);
	});
});

describe('requirements draft', () => {
	it('round-trips requirements through the form draft', () => {
		const requirements = makeRequirements({
			min_salary_uop: 9000,
			contracts: ['uop'],
			work_modes: ['remote', 'hybrid'],
			max_km: 60,
			avoid_skills: ['PHP', 'WordPress'],
			notes: 'Bez nocek',
		});

		const result = fromRequirementsDraft(toRequirementsDraft(requirements));
		const expected = requirements;

		expect(result).toEqual(expected);
	});

	it('splits lists on lines and commas and converts empty numbers to null', () => {
		const draft = { ...toRequirementsDraft(makeRequirements()), want_skills: 'Python, SQL\nPower BI', max_km: '' };

		const converted = fromRequirementsDraft(draft);
		const result = { want: converted.want_skills, km: converted.max_km };
		const expected = { want: ['Python', 'SQL', 'Power BI'], km: null };

		expect(result).toEqual(expected);
	});
});
