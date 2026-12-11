import { describe, expect, it } from 'vitest';
import { actionByKey, actionKey, kmFromInput, toggled, yearsFromInput } from '@/features/rules/lib/ruleCard';

describe('rule card helpers', () => {
	it.each(['starred', 'interesting', 'rejected', 'hidden'])('action key "%s" survives the round trip', key => {
		const result = actionKey(actionByKey(key));

		expect(result).toBe(key);
	});

	it('adds a missing value and removes a present one', () => {
		const result = [toggled(['a'], 'b'), toggled(['a', 'b'], 'a')];
		const expected = [['a', 'b'], ['b']];

		expect(result).toEqual(expected);
	});

	it('empty inputs mean "no limit" and numbers stay in range', () => {
		const result = [kmFromInput(''), kmFromInput('0'), yearsFromInput(''), yearsFromInput('-2')];
		const expected = [null, 1, null, 0];

		expect(result).toEqual(expected);
	});
});
