import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { jobKeys } from '@/features/jobs/api/keys';
import { POLL_MS, useJobStatus } from '@/features/jobs/api/queries/useJobStatus';
import { idleJob } from '@/test/fixtures';
import { renderQueryHook } from '@/test/render';
import { db } from '@/test/mockDb';

const pause = (ms: number) => new Promise(r => setTimeout(r, ms));

describe('useJobStatus – background job progress (TanStack Query, refetchInterval)', () => {
	it('polls every POLL_MS while the job is running and stops once it finishes', async () => {
		db.job = { ...idleJob, running: true, done: 0, total: 3 };
		const { result: hook, client } = renderQueryHook(() => useJobStatus());
		await waitFor(() => expect(hook.current.data?.running).toBe(true));
		await waitFor(() => expect(hook.current.data?.running).toBe(false), { timeout: POLL_MS * 4 });
		const updatesAtEnd = client.getQueryState(jobKeys.status)!.dataUpdateCount;

		await pause(POLL_MS + 200); // idle – no more polling

		const result = {
			done: hook.current.data!.done,
			updatesAtEnd,
			updatesLater: client.getQueryState(jobKeys.status)!.dataUpdateCount,
		};
		const expected = { done: 3, updatesAtEnd: 3, updatesLater: 3 };

		expect(result).toEqual(expected);
	});

	it('a job idle from the start -> a single read', async () => {
		const { result: hook, client } = renderQueryHook(() => useJobStatus());
		await waitFor(() => expect(hook.current.isSuccess).toBe(true));

		await pause(POLL_MS + 200);

		const result = client.getQueryState(jobKeys.status)!.dataUpdateCount;
		const expected = 1;

		expect(result).toBe(expected);
	});
});
