import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useMarkSeen } from '@/features/offers/api/mutations/useMarkSeen';
import { useFreshCount } from '@/features/offers/api/queries/useFreshCount';
import { renderQueryHook } from '@/test/render';

describe('useMarkSeen – "Oznacz jako przejrzane" (TanStack Query)', () => {
	it('the "Nowe" counter refreshes by itself and drops to zero', async () => {
		const { result: hook } = renderQueryHook(() => ({ fresh: useFreshCount(), seen: useMarkSeen() }));
		await waitFor(() => expect(hook.current.fresh.data).toBe(2));

		await act(() => hook.current.seen.mutateAsync());
		await waitFor(() => expect(hook.current.seen.isSuccess).toBe(true)); // mutation state reaches the hook asynchronously
		await waitFor(() => expect(hook.current.fresh.data).toBe(0));

		const result = { lastSeenAt: hook.current.seen.data?.last_seen_at, fresh: hook.current.fresh.data };
		const expected = { lastSeenAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/), fresh: 0 };

		expect(result).toEqual(expected);
	});
});
