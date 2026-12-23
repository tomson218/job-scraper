import { waitFor } from '@testing-library/react';
import { delay, http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { metaKeys } from '@/features/meta/api/keys';
import { useMeta } from '@/features/meta/api/queries/useMeta';
import { ApiError } from '@/shared/lib/http/errors';
import { renderQueryHook } from '@/test/render';
import { api } from '@/test/mockDb';
import { server } from '@/test/server';

describe('useMeta – panel metadata (TanStack Query)', () => {
	it('stores the data under metaKeys.all', async () => {
		const { result: hook, client } = renderQueryHook(() => useMeta());
		await waitFor(() => expect(hook.current.isSuccess).toBe(true));

		const data = hook.current.data!;
		const result = {
			total: data.stats.total,
			sources: data.sources.map(s => s.key),
			cachedIsSame: client.getQueryData(metaKeys.all) === data,
		};
		const expected = { total: 4, sources: ['justjoin', 'pracuj'], cachedIsSame: true };

		expect(result).toEqual(expected);
	});

	it('server unreachable -> query.error: ApiError with a readable message', async () => {
		server.use(http.get(api('/meta'), () => HttpResponse.error()));
		const { result: hook } = renderQueryHook(() => useMeta());
		await waitFor(() => expect(hook.current.isError).toBe(true));

		const result = { isApiError: hook.current.error instanceof ApiError, message: hook.current.error!.message };
		const expected = { isApiError: true, message: expect.stringMatching(/No connection to the server/) };

		expect(result).toEqual(expected);
	});

	it('error without a JSON body -> query.error with the HTTP status and description', async () => {
		server.use(http.get(api('/meta'), () => new HttpResponse('boom', { status: 502, statusText: 'Bad Gateway' })));
		const { result: hook } = renderQueryHook(() => useMeta());
		await waitFor(() => expect(hook.current.isError).toBe(true));

		const error = hook.current.error as ApiError;
		const result = { message: error.message, status: error.status };
		const expected = { message: '502 Bad Gateway', status: 502 };

		expect(result).toEqual(expected);
	});

	it('cancelling the query (cancelQueries) leaves no error in the cache', async () => {
		server.use(
			http.get(api('/meta'), async () => {
				await delay(200);
				return HttpResponse.json({});
			}),
		);
		const { result: hook, client } = renderQueryHook(() => useMeta());
		await waitFor(() => expect(hook.current.isFetching).toBe(true));

		await client.cancelQueries({ queryKey: metaKeys.all });

		const state = client.getQueryState(metaKeys.all);
		const result = { status: state?.status, error: state?.error };
		const expected = { status: 'pending', error: null };

		expect(result).toEqual(expected);
	});
});
