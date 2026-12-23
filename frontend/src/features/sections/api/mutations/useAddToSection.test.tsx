import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useAddToSection } from '@/features/sections/api/mutations/useAddToSection';
import { useSections } from '@/features/sections/api/queries/useSections';
import { useOffers } from '@/features/offers/api/queries/useOffers';
import { DEFAULT_FILTERS } from '@/features/offers/filters/model';
import { db } from '@/test/mockDb';
import { renderQueryHook } from '@/test/render';

const paging = { page: 1, size: 150 };

describe('useAddToSection – putting offers into a section', () => {
	it('the section count and the section view refresh by themselves', async () => {
		db.sections = [{ id: 3, name: 'Shortlist', created_at: '2026-12-16T10:00:00+00:00' }];
		const { result: hook } = renderQueryHook(() => ({
			sections: useSections(),
			inSection: useOffers({ ...DEFAULT_FILTERS, status: 'all', section: 3 }, paging),
			add: useAddToSection(),
		}));
		await waitFor(() => expect(hook.current.inSection.isSuccess).toBe(true));

		await act(() => hook.current.add.mutateAsync({ sectionId: 3, uids: ['a', 'c', 'a'] }));
		await waitFor(() => expect(hook.current.inSection.data?.total).toBe(2));

		const result = { added: hook.current.add.data, count: hook.current.sections.data?.[0].count };
		const expected = { added: { updated: 2 }, count: 2 };

		expect(result).toEqual(expected);
	});

	it('a missing section ends up in mutation.error', async () => {
		const { result: hook } = renderQueryHook(() => useAddToSection());

		act(() => hook.current.mutate({ sectionId: 99, uids: ['a'] }));
		await waitFor(() => expect(hook.current.isError).toBe(true));

		const result = hook.current.error;
		const expected = { message: 'no such section', status: 404 };

		expect(result).toMatchObject(expected);
	});
});
