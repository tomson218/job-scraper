import { waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { offerKeys } from '@/features/offers/api/keys';
import { offersQueryOptions, useOffers } from '@/features/offers/api/queries/useOffers';
import { DEFAULT_FILTERS } from '@/features/offers/filters/model';
import type { Filters, Paging } from '@/features/offers/types/filters';
import { ApiError } from '@/shared/lib/http/errors';
import { makeOffer } from '@/test/fixtures';
import { renderQueryHook } from '@/test/render';
import { api, db } from '@/test/mockDb';
import { server } from '@/test/server';

const all: Filters = { ...DEFAULT_FILTERS, status: 'all' };
const listQueries = (client: ReturnType<typeof renderQueryHook>['client']) =>
	client.getQueryCache().findAll({ queryKey: offerKeys.lists() });

describe('useOffers – a page of offers (TanStack Query)', () => {
	it('returns the page matching the filters and the page number', async () => {
		db.offers = Array.from({ length: 7 }, (_, i) => makeOffer({ uid: `p${i}`, source: 'pracuj' })).concat(
			makeOffer({ uid: 'j0', source: 'justjoin' }),
		);
		const { result: hook } = renderQueryHook(() =>
			useOffers({ ...all, sources: ['pracuj'] }, { page: 2, size: 3 }),
		);
		await waitFor(() => expect(hook.current.isSuccess).toBe(true));

		const result = { uids: hook.current.data!.offers.map(o => o.uid), total: hook.current.data!.total };
		const expected = { uids: ['p3', 'p4', 'p5'], total: 7 }; // total = all matching offers, not just the page

		expect(result).toEqual(expected);
	});

	it('stores the data in the cache under a key with the filters and the page (each combination separately)', async () => {
		const paging: Paging = { page: 1, size: 2 };
		const { result: hook, client } = renderQueryHook(() => useOffers(all, paging));
		await waitFor(() => expect(hook.current.isSuccess).toBe(true));

		const result = {
			cachedIsHookData: client.getQueryData(offersQueryOptions(all, paging).queryKey) === hook.current.data,
			otherPage: client.getQueryData(offersQueryOptions(all, { page: 2, size: 2 }).queryKey),
		};
		const expected = { cachedIsHookData: true, otherPage: undefined };

		expect(result).toEqual(expected);
	});

	it('on a page change shows the previous page until the new one arrives (keepPreviousData)', async () => {
		db.offers = Array.from({ length: 4 }, (_, i) => makeOffer({ uid: `u${i}` }));
		let paging: Paging = { page: 1, size: 2 };
		const { result: hook, rerender } = renderQueryHook(() => useOffers(all, paging));
		const uids = () => hook.current.data!.offers.map(o => o.uid);
		await waitFor(() => expect(hook.current.isSuccess).toBe(true));

		paging = { page: 2, size: 2 };
		rerender();
		const placeholder = { isPlaceholderData: hook.current.isPlaceholderData, uids: uids() };
		await waitFor(() => expect(hook.current.isPlaceholderData).toBe(false));

		const result = { placeholder, uids: uids() };
		const expected = { placeholder: { isPlaceholderData: true, uids: ['u0', 'u1'] }, uids: ['u2', 'u3'] };

		expect(result).toEqual(expected);
	});

	it('going back to a visited page takes the data from the cache (no refetch while fresh)', async () => {
		let paging: Paging = { page: 1, size: 2 };
		const { result: hook, rerender, client } = renderQueryHook(() => useOffers(all, paging));
		client.setDefaultOptions({ queries: { staleTime: Infinity, retry: false } });
		await waitFor(() => expect(hook.current.isSuccess).toBe(true));
		paging = { page: 2, size: 2 };
		rerender();
		await waitFor(() => expect(hook.current.isPlaceholderData).toBe(false));
		const page1Key = offersQueryOptions(all, { page: 1, size: 2 }).queryKey;
		const page1UpdatesBefore = client.getQueryState(page1Key)!.dataUpdateCount;

		paging = { page: 1, size: 2 };
		rerender();

		const result = {
			isFetching: hook.current.isFetching,
			page1Updates: client.getQueryState(page1Key)!.dataUpdateCount,
			listQueries: listQueries(client).length,
		};
		const expected = { isFetching: false, page1Updates: page1UpdatesBefore, listQueries: 2 };

		expect(result).toEqual(expected);
	});

	it('server error -> query.error is an ApiError with the message from the `error` field', async () => {
		server.use(http.get(api('/offers'), () => HttpResponse.json({ error: 'baza zablokowana' }, { status: 500 })));
		const { result: hook } = renderQueryHook(() => useOffers(DEFAULT_FILTERS, { page: 1, size: 150 }));
		await waitFor(() => expect(hook.current.isError).toBe(true));

		const error = hook.current.error;
		const result = { isApiError: error instanceof ApiError, error };
		const expected = {
			isApiError: true,
			error: expect.objectContaining({ message: 'baza zablokowana', status: 500 }),
		};

		expect(result).toEqual(expected);
	});
});
