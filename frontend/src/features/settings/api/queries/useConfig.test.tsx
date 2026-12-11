import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { configKeys } from '@/features/settings/api/keys';
import { useConfig } from '@/features/settings/api/queries/useConfig';
import { renderQueryHook } from '@/test/render';

describe('useConfig – settings (TanStack Query)', () => {
	it('fetches the settings together with the CV profiles', async () => {
		const { result: hook } = renderQueryHook(() => useConfig());
		await waitFor(() => expect(hook.current.isSuccess).toBe(true));

		const data = hook.current.data!;
		const { id, name, file } = data.cv_profiles[0];
		const result = { keywords: data.keywords, firstProfile: { id, name, file } };
		const expected = { keywords: ['SQL', 'C#|.NET'], firstProfile: { id: 'cv1', name: 'Data', file: null } };

		expect(result).toEqual(expected);
	});

	it('staleTime 0: a new view (a new observer) fetches the config again', async () => {
		const first = renderQueryHook(() => useConfig());
		await waitFor(() => expect(first.result.current.isSuccess).toBe(true));

		renderQueryHook(() => useConfig(), { client: first.client });
		await waitFor(() => expect(first.client.getQueryState(configKeys.all)!.dataUpdateCount).toBe(2));

		const result = first.client.getQueryState(configKeys.all)!.dataUpdateCount;
		const expected = 2;

		expect(result).toBe(expected);
	});
});
