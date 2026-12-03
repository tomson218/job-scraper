import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { jobKeys } from '@/features/jobs/api/keys';
import { MAX_ALIVE_UIDS, useStartAlive } from '@/features/jobs/api/mutations/useStartAlive';
import type { JobStatus } from '@/features/jobs/types/jobStatus';
import { renderQueryHook } from '@/test/render';

describe('useStartAlive – liveness check (TanStack Query)', () => {
	it('without a list: checks all offers; the job status goes to the cache', async () => {
		const { result: hook, client } = renderQueryHook(() => useStartAlive());

		await act(() => hook.current.mutateAsync(undefined));
		await waitFor(() => expect(hook.current.isSuccess).toBe(true)); // mutation state reaches the hook asynchronously

		const data = hook.current.data!;
		const cached = client.getQueryData<JobStatus>(jobKeys.status)!;
		const result = {
			response: { started: data.started, phase: data.phase, total: data.total },
			cached: { running: cached.running, phase: cached.phase },
		};
		const expected = {
			response: { started: true, phase: 'alive', total: 3 },
			cached: { running: true, phase: 'alive' },
		};

		expect(result).toEqual(expected);
	});

	it(`with a list: the backend gets at most ${MAX_ALIVE_UIDS} offers (API limit)`, async () => {
		const { result: hook } = renderQueryHook(() => useStartAlive());
		const uids = Array.from({ length: MAX_ALIVE_UIDS + 500 }, (_, i) => `u${i}`);

		await act(() => hook.current.mutateAsync(uids));
		await waitFor(() => expect(hook.current.isSuccess).toBe(true)); // mutation state reaches the hook asynchronously

		const result = hook.current.data?.total;
		const expected = MAX_ALIVE_UIDS;

		expect(result).toBe(expected);
	});
});
