import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { marketKeys } from '@/features/market/api/keys';
import { useSkillGaps } from '@/features/market/api/queries/useSkillGaps';
import { renderQueryHook } from '@/test/render';
import { db } from '@/test/mockDb';

describe('useSkillGaps – skill gap report (TanStack Query)', () => {
	it('sends the filters and caches the report under their parameters', async () => {
		const { result: hook, client } = renderQueryHook(() =>
			useSkillGaps({ days: 30, keyword: '', categories: [], cv: 'cv1' }),
		);
		await waitFor(() => expect(hook.current.isSuccess).toBe(true));

		const result = {
			sent: db.lastMarketParams,
			cached: client.getQueryData(marketKeys.skills('days=30&cv=cv1')),
		};
		const expected = { sent: 'days=30&cv=cv1', cached: hook.current.data };

		expect(result).toEqual(expected);
	});
});
