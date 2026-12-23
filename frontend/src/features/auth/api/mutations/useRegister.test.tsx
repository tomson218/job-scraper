import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { authKeys } from '@/features/auth/api/keys';
import { useRegister } from '@/features/auth/api/mutations/useRegister';
import type { User } from '@/features/auth/types/user';
import { makeUser } from '@/test/fixtures';
import { renderQueryHook } from '@/test/render';
import { db } from '@/test/mockDb';

describe('useRegister – creating an account (TanStack Query)', () => {
	it('logs the new account in (auth cache)', async () => {
		db.user = null;
		const { result: hook, client } = renderQueryHook(() => useRegister());

		await act(() => hook.current.mutateAsync({ email: 'new@example.com', password: 'long enough' }));

		const result = client.getQueryData<User>(authKeys.me)?.email;
		const expected = 'new@example.com';

		expect(result).toBe(expected);
	});

	it('exposes the server message when the e-mail is taken', async () => {
		db.user = null;
		const { result: hook } = renderQueryHook(() => useRegister());

		act(() => hook.current.mutate({ email: makeUser().email, password: 'long enough' }));
		await waitFor(() => expect(hook.current.isError).toBe(true));

		const result = hook.current.error?.message;
		const expected = 'an account with this e-mail already exists';

		expect(result).toBe(expected);
	});
});
