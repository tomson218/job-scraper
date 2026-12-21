import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { sectionKeys } from '@/features/sections/api/keys';
import { useSections } from '@/features/sections/api/queries/useSections';
import { db } from '@/test/mockDb';
import { renderQueryHook } from '@/test/render';

describe('useSections – the user’s sections', () => {
	it('lists the sections with the number of offers in each, under sectionKeys.all', async () => {
		db.sections = [{ id: 1, name: 'To ask about', created_at: '2026-12-16T10:00:00+00:00' }];
		db.sectionItems = { 1: ['a', 'b'] };
		const { result: hook, client } = renderQueryHook(() => useSections());
		await waitFor(() => expect(hook.current.isSuccess).toBe(true));

		const result = { data: hook.current.data, cached: client.getQueryData(sectionKeys.all) };
		const expected = {
			data: [{ id: 1, name: 'To ask about', created_at: '2026-12-16T10:00:00+00:00', count: 2 }],
			cached: hook.current.data,
		};

		expect(result).toEqual(expected);
	});
});
