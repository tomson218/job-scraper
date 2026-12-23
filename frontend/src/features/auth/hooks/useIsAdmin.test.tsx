import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { authKeys } from '@/features/auth/api/keys';
import { useIsAdmin } from '@/features/auth/hooks/useIsAdmin';
import { makeUser } from '@/test/fixtures';
import { renderQueryHook } from '@/test/render';
import { db } from '@/test/mockDb';

describe('useIsAdmin – the logged-in account is an admin', () => {
	it('is true for an admin', async () => {
		const { result: hook } = renderQueryHook(() => useIsAdmin());

		await waitFor(() => expect(hook.current).toBe(true));
		const result = hook.current;
		const expected = true;

		expect(result).toBe(expected);
	});

	it('is false for a plain user', async () => {
		db.user = makeUser({ role: 'user' });
		const { result: hook, client } = renderQueryHook(() => useIsAdmin());

		await waitFor(() => expect(client.getQueryData(authKeys.me)).toBeTruthy());
		const result = hook.current;
		const expected = false;

		expect(result).toBe(expected);
	});
});
