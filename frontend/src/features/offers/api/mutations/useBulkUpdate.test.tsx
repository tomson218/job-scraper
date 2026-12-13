import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { metaKeys } from '@/features/meta/api/keys';
import { useBulkUpdate } from '@/features/offers/api/mutations/useBulkUpdate';
import { useOffers } from '@/features/offers/api/queries/useOffers';
import { DEFAULT_FILTERS } from '@/features/offers/filters/model';
import { makeMeta } from '@/test/fixtures';
import { createTestQueryClient, renderQueryHook } from '@/test/render';

const paging = { page: 1, size: 150 };

describe('useBulkUpdate – moving many offers at once (TanStack Query)', () => {
	it('after moving to "Hidden" the mounted lists refresh by themselves', async () => {
		const client = createTestQueryClient();
		client.setQueryData(metaKeys.all, makeMeta());
		const { result: hook } = renderQueryHook(
			() => ({
				active: useOffers({ ...DEFAULT_FILTERS, status: 'active' }, paging),
				hidden: useOffers({ ...DEFAULT_FILTERS, status: 'hidden' }, paging),
				bulk: useBulkUpdate(),
			}),
			{ client },
		);
		const hiddenUids = () => hook.current.hidden.data!.offers.map(o => o.uid);
		const activeUids = () => hook.current.active.data!.offers.map(o => o.uid);
		await waitFor(() => expect(hook.current.active.isSuccess).toBe(true));
		await waitFor(() => expect(hook.current.hidden.isSuccess).toBe(true));
		const hiddenTotalBefore = hook.current.hidden.data!.total;

		await act(() => hook.current.bulk.mutateAsync({ uids: ['a', 'b'], status: 'hidden' }));
		await waitFor(() => expect(hook.current.bulk.isSuccess).toBe(true)); // mutation state reaches the hook asynchronously
		await waitFor(() => expect(hiddenUids()).toEqual(['a', 'b']));

		const result = {
			hiddenTotalBefore,
			data: hook.current.bulk.data,
			variables: hook.current.bulk.variables,
			hidden: hiddenUids(),
			active: activeUids(),
			metaInvalidated: client.getQueryState(metaKeys.all)?.isInvalidated,
		};
		const expected = {
			hiddenTotalBefore: 0,
			data: { updated: 2 },
			variables: { uids: ['a', 'b'], status: 'hidden' },
			hidden: ['a', 'b'],
			active: ['c'],
			metaInvalidated: true,
		};

		expect(result).toEqual(expected);
	});

	it('stars many offers at once', async () => {
		const { result: hook } = renderQueryHook(() => ({
			starred: useOffers({ ...DEFAULT_FILTERS, status: 'starred' }, paging),
			bulk: useBulkUpdate(),
		}));
		await waitFor(() => expect(hook.current.starred.data?.total).toBe(1));

		await act(() => hook.current.bulk.mutateAsync({ uids: ['a', 'c'], starred: 1 }));
		await waitFor(() => expect(hook.current.bulk.isSuccess).toBe(true)); // mutation state reaches the hook asynchronously
		await waitFor(() => expect(hook.current.starred.data?.total).toBe(3));

		const result = hook.current.starred.data?.total;
		const expected = 3;

		expect(result).toBe(expected);
	});

	it('a validation error from the backend ends up in mutation.error', async () => {
		const { result: hook } = renderQueryHook(() => useBulkUpdate());

		act(() => hook.current.mutate({ uids: ['a'] }));
		await waitFor(() => expect(hook.current.isError).toBe(true));

		const result = hook.current.error;
		const expected = { message: 'give status, starred or note_append', status: 400 };

		expect(result).toMatchObject(expected);
	});
});
