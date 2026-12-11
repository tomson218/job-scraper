import { describe, expect, it } from 'vitest';
import { blankProfile, mergeSkills } from '@/features/cv/model/profile';

describe('cv profile model', () => {
	it('creates an empty junior profile with the given name', () => {
		const { name, skills, level, file } = blankProfile('Data');

		const result = { name, skills, level, file };
		const expected = { name: 'Data', skills: [], level: 'junior', file: null };

		expect(result).toEqual(expected);
	});

	it('adds only the skills that are missing, ignoring case', () => {
		const result = mergeSkills(['Python'], ['python', 'SQL']);
		const expected = { skills: ['Python', 'SQL'], added: ['SQL'] };

		expect(result).toEqual(expected);
	});
});
