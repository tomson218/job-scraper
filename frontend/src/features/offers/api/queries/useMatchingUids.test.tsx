import { act } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { matchingUidsQueryOptions, useFetchMatchingUids } from '@/features/offers/api/queries/useMatchingUids';
import { DEFAULT_FILTERS } from '@/features/offers/filters/model';
import type { Filters } from '@/features/offers/types/filters';
import type { MatchingUids } from '@/features/offers/types/requests';
import { makeOffer } from '@/test/fixtures';
import { renderQueryHook } from '@/test/render';
import { db } from '@/test/server';

describe('useFetchMatchingUids – "select all matching" (TanStack Query)', () => {
	it('returns the uids of ALL matching offers and caches them under the filters key', async () => {
		db.offers = Array.from({ length: 400 }, (_, i) =>
			makeOffer({ uid: `u${i}`, status: i < 300 ? 'new' : 'hidden' }),
		);
		const filters: Filters = { ...DEFAULT_FILTERS, status: 'active' };
		const { result: hook, client } = renderQueryHook(() => useFetchMatchingUids());

		let matching!: MatchingUids;
		await act(async () => {
			matching = await hook.current(filters);
		});

		const result = {
			total: matching.total,
			uidCount: matching.uids.length,
			cached: client.getQueryData(matchingUidsQueryOptions(filters).queryKey),
		};
		const expected = { total: 300, uidCount: 300, cached: matching };

		expect(result).toEqual(expected);
	});

	it('staleTime 0: every call takes the current state (offers may have changed status)', async () => {
		const { result: hook } = renderQueryHook(() => useFetchMatchingUids());
		let first!: MatchingUids, second!: MatchingUids;

		await act(async () => {
			first = await hook.current(DEFAULT_FILTERS);
		});
		db.offers = db.offers.slice(0, 1);
		await act(async () => {
			second = await hook.current(DEFAULT_FILTERS);
		});

		const result = [first.total, second.total];
		const expected = [3, 1];

		expect(result).toEqual(expected);
	});
});
