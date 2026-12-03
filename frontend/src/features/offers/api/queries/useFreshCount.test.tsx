import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { offerKeys } from '@/features/offers/api/keys';
import { useFreshCount } from '@/features/offers/api/queries/useFreshCount';
import type { OffersPage } from '@/features/offers/types/requests';
import { makeOffer } from '@/test/fixtures';
import { renderQueryHook } from '@/test/render';
import { db } from '@/test/server';

describe('useFreshCount – the "Nowe" tab counter (TanStack Query)', () => {
	it('`select` returns just the number while the cache keeps the full response (one offer)', async () => {
		db.offers = [makeOffer({ status: 'new' }), makeOffer({ status: 'new' }), makeOffer({ status: 'applied' })];
		const { result: hook, client } = renderQueryHook(() => useFreshCount());
		await waitFor(() => expect(hook.current.data).toBe(2));

		const cached = client.getQueryData<OffersPage>(offerKeys.freshCount())!;
		const result = { count: hook.current.data, total: cached.total, cachedOffers: cached.offers.length };
		const expected = { count: 2, total: 2, cachedOffers: 1 }; // limit=1 – only the total matters

		expect(result).toEqual(expected);
	});
});
