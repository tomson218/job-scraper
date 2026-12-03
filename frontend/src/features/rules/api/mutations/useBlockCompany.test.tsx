import { describe, expect, it } from 'vitest';
import { blockCompany } from '@/features/rules/api/mutations/useBlockCompany';
import { makeOffer } from '@/test/fixtures';
import { db } from '@/test/server';

describe('blockCompany', () => {
	it('sends the company and returns how many offers were hidden', async () => {
		db.offers = [makeOffer({ company: 'Alfa' }), makeOffer({ company: 'Beta' })];

		const result = await blockCompany('Alfa');
		const expected = { company: 'Alfa', total: 1 };

		expect(result).toEqual(expected);
	});
});
