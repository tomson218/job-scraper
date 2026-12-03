import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useStartScrape } from '@/features/jobs/api/mutations/useStartScrape';
import { POLL_MS, useJobStatus } from '@/features/jobs/api/queries/useJobStatus';
import { renderQueryHook } from '@/test/render';

describe('useStartScrape – starting a scrape (TanStack Query)', () => {
	it('the status from the response goes to the cache, so useJobStatus sees running=true at once and starts polling', async () => {
		const { result: hook } = renderQueryHook(() => ({ status: useJobStatus(), start: useStartScrape() }));
		await waitFor(() => expect(hook.current.status.data?.running).toBe(false));

		await act(() => hook.current.start.mutateAsync({ only: ['justjoin'] }));
		await waitFor(() => expect(hook.current.start.isSuccess).toBe(true)); // mutation state reaches the hook asynchronously
		// in the status `started` is a timestamp, not the boolean from the start response
		const status: Record<string, unknown> = { ...hook.current.status.data };
		const afterStart = {
			started: hook.current.start.data?.started,
			running: status.running,
			statusStartedIsTrue: status.started === true,
		};
		await waitFor(() => expect(hook.current.status.data?.running).toBe(false), { timeout: POLL_MS * 3 });

		const result = { afterStart, runningAtEnd: hook.current.status.data?.running };
		const expected = {
			afterStart: { started: true, running: true, statusStartedIsTrue: false },
			runningAtEnd: false,
		};

		expect(result).toEqual(expected);
	});

	it('a second start while a job is running -> started=false (another job is running)', async () => {
		const { result: hook } = renderQueryHook(() => useStartScrape());
		await act(() => hook.current.mutateAsync(undefined));
		await waitFor(() => expect(hook.current.isSuccess).toBe(true)); // mutation state reaches the hook asynchronously

		await act(() => hook.current.mutateAsync(undefined));
		await waitFor(() => expect(hook.current.data?.started).toBe(false));

		const result = { started: hook.current.data?.started, running: hook.current.data?.running };
		const expected = { started: false, running: true };

		expect(result).toEqual(expected);
	});
});
