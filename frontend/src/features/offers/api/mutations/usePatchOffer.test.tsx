import { act, waitFor } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { metaKeys } from '@/features/meta/api/keys';
import { usePatchOffer } from '@/features/offers/api/mutations/usePatchOffer';
import { useOffers } from '@/features/offers/api/queries/useOffers';
import { DEFAULT_FILTERS } from '@/features/offers/filters/model';
import type { Filters, Paging } from '@/features/offers/types/filters';
import { makeMeta } from '@/test/fixtures';
import { createTestQueryClient, renderQueryHook } from '@/test/render';
import { api } from '@/test/mockDb';
import { server } from '@/test/server';

const filters: Filters = { ...DEFAULT_FILTERS, status: 'active' };
const paging: Paging = { page: 1, size: 150 };

/** The list (useOffers) and the mutation (usePatchOffer) on the same QueryClient – as in OfferList. */
async function setup() {
	const client = createTestQueryClient();
	client.setQueryData(metaKeys.all, makeMeta());
	const { result: hook } = renderQueryHook(
		() => ({ list: useOffers(filters, paging), patch: usePatchOffer(filters, paging) }),
		{ client },
	);
	await waitFor(() => expect(hook.current.list.isSuccess).toBe(true));
	const uids = () => hook.current.list.data!.offers.map(o => o.uid);
	const offer = (uid: string) => hook.current.list.data!.offers.find(o => o.uid === uid);
	return { hook, client, uids, offer };
}

describe('usePatchOffer – changing a single offer (TanStack Query)', () => {
	it('the list changes immediately (optimistically), before the server responds', async () => {
		server.use(
			http.patch(api('/offers/:uid'), async () => {
				await delay(100);
				return HttpResponse.json({ ok: true });
			}),
		);
		const { hook, offer } = await setup();

		act(() => hook.current.patch.mutate({ uid: 'a', patch: { starred: 1 } }));
		await waitFor(() => expect(offer('a')?.starred).toBe(1));
		const whilePending = {
			starred: offer('a')?.starred,
			pending: hook.current.patch.isPending,
			variables: hook.current.patch.variables,
		};
		await waitFor(() => expect(hook.current.patch.isSuccess).toBe(true));

		const result = { whilePending, data: hook.current.patch.data };
		const expected = {
			whilePending: { starred: 1, pending: true, variables: { uid: 'a', patch: { starred: 1 } } },
			data: { ok: true },
		};

		expect(result).toEqual(expected);
	});

	it('an offer that no longer fits the tab disappears from the page and the total drops', async () => {
		const { hook, uids } = await setup();
		const uidsBefore = uids();

		act(() => hook.current.patch.mutate({ uid: 'b', patch: { status: 'rejected' } }));
		await waitFor(() => expect(uids()).toEqual(['a', 'c']));

		const result = { uidsBefore, uids: uids(), total: hook.current.list.data!.total };
		const expected = { uidsBefore: ['a', 'b', 'c'], uids: ['a', 'c'], total: 2 };

		expect(result).toEqual(expected);
	});

	it('after saving, the list is refetched (server state) and the tab counters are invalidated', async () => {
		const { hook, client, offer } = await setup();
		const fetchedAt = hook.current.list.dataUpdatedAt;

		await act(() => hook.current.patch.mutateAsync({ uid: 'a', patch: { status: 'interesting' } }));
		await waitFor(() => expect(hook.current.patch.isSuccess).toBe(true)); // mutation state reaches the hook asynchronously
		await waitFor(() => expect(hook.current.list.dataUpdatedAt).toBeGreaterThan(fetchedAt)); // refetch after onSettled

		const result = {
			status: offer('a')?.status,
			metaInvalidated: client.getQueryState(metaKeys.all)?.isInvalidated,
		};
		const expected = { status: 'interesting', metaInvalidated: true };

		expect(result).toEqual(expected);
	});

	it('server error: the change is rolled back and mutation.error has the message', async () => {
		server.use(http.patch(api('/offers/:uid'), () => HttpResponse.json({ error: 'disk full' }, { status: 500 })));
		const { hook, uids } = await setup();

		act(() => hook.current.patch.mutate({ uid: 'b', patch: { status: 'hidden' } }));
		await waitFor(() => expect(hook.current.patch.isError).toBe(true));

		const result = {
			message: hook.current.patch.error?.message,
			uids: uids(),
			total: hook.current.list.data!.total,
		};
		const expected = { message: 'disk full', uids: ['a', 'b', 'c'], total: 3 };

		expect(result).toEqual(expected);
	});
});
