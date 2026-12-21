import { describe, expect, it } from 'vitest';
import { withState } from '@/features/offers/lib/offerState';
import type { Offer } from '@/features/offers/types/offer';

type State = Pick<Offer, 'status' | 'starred'>;

describe('withState – rejected, interesting and starred exclude each other', () => {
	it.each<[string, State, Partial<State>, State]>([
		[
			'rejecting takes the star away',
			{ status: 'new', starred: 1 },
			{ status: 'rejected' },
			{ status: 'rejected', starred: 0 },
		],
		[
			'rejecting an interesting offer leaves only rejected',
			{ status: 'interesting', starred: 1 },
			{ status: 'rejected' },
			{ status: 'rejected', starred: 0 },
		],
		[
			'starring a rejected offer brings it back to new',
			{ status: 'rejected', starred: 0 },
			{ starred: 1 },
			{ status: 'new', starred: 1 },
		],
		[
			'rejecting and starring at once leaves it rejected',
			{ status: 'new', starred: 0 },
			{ status: 'rejected', starred: 1 },
			{ status: 'rejected', starred: 0 },
		],
		[
			'other changes stay as they are',
			{ status: 'new', starred: 1 },
			{ status: 'interesting' },
			{ status: 'interesting', starred: 1 },
		],
	])('%s', (_name, offer, patch, expected) => {
		const result = withState(offer, patch);

		expect(result).toEqual(expected);
	});
});
