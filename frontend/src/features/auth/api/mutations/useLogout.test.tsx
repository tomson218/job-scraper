import { act } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { authKeys } from '@/features/auth/api/keys';
import { useLogout } from '@/features/auth/api/mutations/useLogout';
import { configKeys } from '@/features/settings/api/keys';
import { makeUser } from '@/test/fixtures';
import { makeConfig } from '@/test/settingsFixtures';
import { renderQueryHook } from '@/test/render';

describe('useLogout – logging out (TanStack Query)', () => {
	it('forgets the user and every cached response of theirs', async () => {
		const { result: hook, client } = renderQueryHook(() => useLogout());
		client.setQueryData(authKeys.me, makeUser());
		client.setQueryData(configKeys.all, makeConfig());

		await act(() => hook.current.mutateAsync());

		const result = { user: client.getQueryData(authKeys.me), config: client.getQueryData(configKeys.all) };
		const expected = { user: null, config: undefined };

		expect(result).toEqual(expected);
	});
});
