import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useCurrentUser } from '@/features/auth/api/queries/useCurrentUser';
import { makeUser } from '@/test/fixtures';
import { renderQueryHook } from '@/test/render';
import { db } from '@/test/server';

describe('useCurrentUser – the logged-in user (TanStack Query)', () => {
	it('returns the logged-in user', async () => {
		const { result: hook } = renderQueryHook(() => useCurrentUser());
		await waitFor(() => expect(hook.current.isSuccess).toBe(true));

		const result = hook.current.data;
		const expected = makeUser();

		expect(result).toEqual(expected);
	});

	it('returns null (not an error) for a guest', async () => {
		db.user = null;
		const { result: hook } = renderQueryHook(() => useCurrentUser());
		await waitFor(() => expect(hook.current.isSuccess).toBe(true));

		const result = hook.current.data;
		const expected = null;

		expect(result).toBe(expected);
	});
});
