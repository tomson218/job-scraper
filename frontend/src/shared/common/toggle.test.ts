import { describe, expect, it } from 'vitest';
import { toggle } from '@/shared/common/toggle';

describe('toggle', () => {
	it('adds a missing value and removes a present one', () => {
		const result = { added: toggle(['uop'], 'b2b'), removed: toggle(['uop', 'b2b'], 'uop') };
		const expected = { added: ['uop', 'b2b'], removed: ['b2b'] };

		expect(result).toEqual(expected);
	});
});
