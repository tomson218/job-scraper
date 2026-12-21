import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { authKeys } from '@/features/auth/api/keys';
import { useLogin } from '@/features/auth/api/mutations/useLogin';
import { makeUser, TEST_PASSWORD } from '@/test/fixtures';
import { renderQueryHook } from '@/test/render';
import { db } from '@/test/mockDb';

describe('useLogin – logging in (TanStack Query)', () => {
	it('puts the user into the auth cache', async () => {
		db.user = null;
		const { result: hook, client } = renderQueryHook(() => useLogin());

		await act(() => hook.current.mutateAsync({ email: makeUser().email, password: TEST_PASSWORD }));

		const result = client.getQueryData(authKeys.me);
		const expected = makeUser();

		expect(result).toEqual(expected);
	});

	it('exposes the server message for a wrong password', async () => {
		db.user = null;
		const { result: hook } = renderQueryHook(() => useLogin());

		act(() => hook.current.mutate({ email: makeUser().email, password: 'wrong one' }));
		await waitFor(() => expect(hook.current.isError).toBe(true));

		const result = hook.current.error?.message;
		const expected = 'wrong e-mail or password';

		expect(result).toBe(expected);
	});
});
