import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useApplicationStats } from '@/features/applications/api/queries/useApplicationStats';
import { renderQueryHook } from '@/test/render';
import { db } from '@/test/server';

describe('useApplicationStats', () => {
	it('returns the report from the API', async () => {
		const { result: hook } = renderQueryHook(() => useApplicationStats());
		await waitFor(() => expect(hook.current.isSuccess).toBe(true));

		const result = hook.current.data;
		const expected = db.applicationStats;

		expect(result).toEqual(expected);
	});
});
