import { describe, expect, it } from 'vitest';
import { previousStates } from '@/features/offers/lib/previousStates';
import { makeOffer } from '@/test/fixtures';

describe('previousStates', () => {
	it('groups the selected offers by their earlier status and star', () => {
		const offers = [
			makeOffer({ uid: 'a', status: 'new', starred: 1 }),
			makeOffer({ uid: 'b', status: 'interesting', starred: 0 }),
			makeOffer({ uid: 'c', status: 'new', starred: 1 }),
		];

		const result = previousStates(offers, ['a', 'b', 'c']);

		const expected = [
			[{ status: 'new', starred: 1 }, ['a', 'c']],
			[{ status: 'interesting', starred: 0 }, ['b']],
		];
		expect(result).toEqual(expected);
	});

	it('gives nothing to undo when a selected offer is not on the page', () => {
		const offers = [makeOffer({ uid: 'a' })];

		const result = previousStates(offers, ['a', 'elsewhere']);

		const expected: unknown[] = [];
		expect(result).toEqual(expected);
	});
});
