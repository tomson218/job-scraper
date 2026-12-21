import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useCreateSection } from '@/features/sections/api/mutations/useCreateSection';
import { useSections } from '@/features/sections/api/queries/useSections';
import { db } from '@/test/mockDb';
import { renderQueryHook } from '@/test/render';

describe('useCreateSection – a new named section', () => {
	it('the new section shows up in the list', async () => {
		const { result: hook } = renderQueryHook(() => ({ sections: useSections(), create: useCreateSection() }));
		await waitFor(() => expect(hook.current.sections.isSuccess).toBe(true));

		await act(() => hook.current.create.mutateAsync({ name: '  Remote   shortlist ' }));
		await waitFor(() => expect(hook.current.sections.data).toHaveLength(1));

		const result = hook.current.sections.data?.map(s => s.name);
		const expected = ['Remote shortlist'];

		expect(result).toEqual(expected);
	});

	it('a name already used (any case) is refused', async () => {
		db.sections = [{ id: 1, name: 'Shortlist', created_at: '2026-12-16T10:00:00+00:00' }];
		const { result: hook } = renderQueryHook(() => useCreateSection());

		act(() => hook.current.mutate({ name: 'SHORTLIST' }));
		await waitFor(() => expect(hook.current.isError).toBe(true));

		const result = hook.current.error;
		const expected = { message: 'a section named "SHORTLIST" already exists', status: 400 };

		expect(result).toMatchObject(expected);
	});
});
