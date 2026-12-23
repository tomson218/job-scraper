import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useSendTestEmail } from '@/features/settings/api/mutations/useSendTestEmail';
import { makeConfig } from '@/test/settingsFixtures';
import { renderQueryHook } from '@/test/render';
import { db } from '@/test/mockDb';

describe('useSendTestEmail – test notification email (TanStack Query)', () => {
	it('returns the recipient when the server sent the email', async () => {
		db.config = makeConfig({ notify: { ...makeConfig().notify, smtp_host: 'smtp.x.pl', to: 'ja@x.pl' } });
		const { result: hook } = renderQueryHook(() => useSendTestEmail());

		await act(() => hook.current.mutateAsync());
		await waitFor(() => expect(hook.current.isSuccess).toBe(true));

		const result = hook.current.data;
		const expected = { sent: true, to: 'ja@x.pl' };

		expect(result).toEqual(expected);
	});

	it('exposes the server message when settings are missing', async () => {
		const { result: hook } = renderQueryHook(() => useSendTestEmail());

		act(() => hook.current.mutate());
		await waitFor(() => expect(hook.current.isError).toBe(true));

		const result = hook.current.error?.message;
		const expected = 'fill in the SMTP server and the recipient address';

		expect(result).toBe(expected);
	});
});
