import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { metaKeys } from '@/features/meta/api/keys';
import { configKeys } from '@/features/settings/api/keys';
import { useSaveConfig } from '@/features/settings/api/mutations/useSaveConfig';
import type { Config } from '@/features/settings/types/config';
import { makeMeta } from '@/test/fixtures';
import { makeConfig } from '@/test/settingsFixtures';
import { createTestQueryClient, renderQueryHook } from '@/test/render';

describe('useSaveConfig – saving settings (TanStack Query)', () => {
	it('the server response goes to the config cache and meta is invalidated', async () => {
		const client = createTestQueryClient();
		client.setQueryData(configKeys.all, makeConfig());
		client.setQueryData(metaKeys.all, makeMeta());
		const { result: hook } = renderQueryHook(() => useSaveConfig(), { client });

		await act(() => hook.current.mutateAsync({ keywords: ['Rust'] }));
		await waitFor(() => expect(hook.current.isSuccess).toBe(true)); // mutation state reaches the hook asynchronously

		const cached = client.getQueryData<Config>(configKeys.all)!;
		const result = {
			variables: hook.current.variables,
			cached,
			keywords: cached.keywords,
			cvProfiles: cached.cv_profiles.map(p => p.name), // fields that were not sent stay
			metaInvalidated: client.getQueryState(metaKeys.all)?.isInvalidated,
		};
		const expected = {
			variables: { keywords: ['Rust'] },
			cached: hook.current.data,
			keywords: ['Rust'],
			cvProfiles: ['Data'],
			metaInvalidated: true,
		};

		expect(result).toEqual(expected);
	});
});
