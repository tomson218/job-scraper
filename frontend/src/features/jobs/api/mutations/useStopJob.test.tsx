import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useStartScrape } from '@/features/jobs/api/mutations/useStartScrape';
import { useStopJob } from '@/features/jobs/api/mutations/useStopJob';
import { useJobStatus } from '@/features/jobs/api/queries/useJobStatus';
import { renderQueryHook } from '@/test/render';

describe('useStopJob – stopping a job (TanStack Query)', () => {
	it('after stopping, the polled status shows the job is no longer running', async () => {
		const { result: hook } = renderQueryHook(() => ({
			status: useJobStatus(),
			start: useStartScrape(),
			stop: useStopJob(),
		}));
		await act(() => hook.current.start.mutateAsync({ only: ['a', 'b', 'c', 'd', 'e'] }));
		await waitFor(() => expect(hook.current.start.isSuccess).toBe(true)); // mutation state reaches the hook asynchronously
		const runningBeforeStop = hook.current.status.data?.running;

		await act(() => hook.current.stop.mutateAsync());
		await waitFor(() => expect(hook.current.stop.isSuccess).toBe(true)); // mutation state reaches the hook asynchronously
		const stopResponse = hook.current.stop.data;
		await waitFor(() => expect(hook.current.status.data?.running).toBe(false), { timeout: 3000 });

		const result = { runningBeforeStop, stopResponse, runningAfterStop: hook.current.status.data?.running };
		const expected = { runningBeforeStop: true, stopResponse: { stopping: true }, runningAfterStop: false };

		expect(result).toEqual(expected);
	});
});
