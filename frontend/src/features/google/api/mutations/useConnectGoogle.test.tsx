import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useConnectGoogle } from '@/features/google/api/mutations/useConnectGoogle';
import { db } from '@/test/mockDb';
import { renderQueryHook } from '@/test/render';

describe('useConnectGoogle', () => {
	it("sends the browser to Google's consent page", async () => {
		const visited: string[] = [];
		const { result: hook } = renderQueryHook(() => useConnectGoogle(url => visited.push(url)));

		act(() => hook.current.mutate());
		await waitFor(() => expect(hook.current.isSuccess).toBe(true));

		const result = visited;
		const expected = [db.google.consentUrl];
		expect(result).toEqual(expected);
	});
});
