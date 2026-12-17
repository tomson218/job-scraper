import { describe, expect, it } from 'vitest';
import { addRole, cleanRole, isNewRole, roleChoices, searchRoles, toggleRole } from '@/features/cv/model/roles';

const limits = { max_roles: 3, max_length: 12 };

describe('CV profile job titles', () => {
	it.each([
		{ raw: '  Data   Analyst, ', expected: 'Data Analyst' },
		{ raw: '- Analyst |', expected: 'Analyst' },
		{ raw: 'Very long job title', expected: 'Very long jo' },
	])('cleanRole("$raw") -> "$expected"', ({ raw, expected }) => {
		const result = cleanRole(raw, limits.max_length);

		expect(result).toBe(expected);
	});

	it('the choices are the offered titles, then the used ones, each once (case and Polish letters ignored)', () => {
		const result = roleChoices(['Data Engineer', 'Analityk danych'], ['data engineer', 'Analityk Danych', 'BI']);
		const expected = ['Data Engineer', 'Analityk danych', 'BI'];

		expect(result).toEqual(expected);
	});

	it('ticking adds the title, ticking again (any case) removes it', () => {
		const ticked = toggleRole(['BI'], 'Frontend', limits);

		const result = { ticked, unticked: toggleRole(ticked, 'FRONTEND', limits) };
		const expected = { ticked: ['BI', 'Frontend'], unticked: ['BI'] };

		expect(result).toEqual(expected);
	});

	it('a full list takes no more titles', () => {
		const full = ['A', 'B', 'C'];

		const result = { ticked: toggleRole(full, 'D', limits), typed: addRole(full, 'D', limits) };
		const expected = { ticked: full, typed: full };

		expect(result).toEqual(expected);
	});

	it.each([
		{ typed: ' Web  Developer ', expected: ['BI', 'Web Develope'] },
		{ typed: 'bi', expected: ['BI'] },
		{ typed: ' , ', expected: ['BI'] },
	])('typing "$typed" -> $expected', ({ typed, expected }) => {
		const result = addRole(['BI'], typed, limits);

		expect(result).toEqual(expected);
	});
});

describe('searching the job title dropdown', () => {
	const choices = ['Data Engineer', 'Analityk danych', 'BI Developer'];

	it.each([
		{ query: 'DATA', expected: ['Data Engineer'] },
		{ query: 'DANYCH', expected: ['Analityk danych'] },
		{ query: 'dane', expected: [] },
		{ query: 'analityk DANYCH', expected: ['Analityk danych'] },
		{ query: '  ', expected: choices },
	])('"$query" -> $expected', ({ query, expected }) => {
		const result = searchRoles(choices, query);

		expect(result).toEqual(expected);
	});

	it.each([
		{ query: 'Data Steward', expected: true },
		{ query: 'bi developer', expected: false },
		{ query: ' , ', expected: false },
	])('"$query" can be added as a new title: $expected', ({ query, expected }) => {
		const result = isNewRole(choices, query, limits.max_length);

		expect(result).toBe(expected);
	});
});
