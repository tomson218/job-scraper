import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useDeleteCvFile } from '@/features/cv/api/mutations/useDeleteCvFile';
import { useConfig } from '@/features/settings/api/queries/useConfig';
import { renderQueryHook } from '@/test/render';
import { db } from '@/test/mockDb';

describe('useDeleteCvFile – deleting a CV file (TanStack Query)', () => {
	it('deletes the file; after a config refetch the profile has no file', async () => {
		db.cvFiles.cv1 = { name: 'stare.pdf', size: 2048, uploaded: '2026-11-01T00:00:00Z' };
		const { result: hook } = renderQueryHook(() => ({ config: useConfig(), remove: useDeleteCvFile() }));
		await waitFor(() => expect(hook.current.config.data?.cv_profiles[0].file?.name).toBe('stare.pdf'));

		await act(() => hook.current.remove.mutateAsync('cv1'));
		await waitFor(() => expect(hook.current.remove.isSuccess).toBe(true)); // mutation state reaches the hook asynchronously
		await act(() => hook.current.config.refetch());
		await waitFor(() => expect(hook.current.config.data!.cv_profiles[0].file).toBeNull());

		const result = { response: hook.current.remove.data, file: hook.current.config.data!.cv_profiles[0].file };
		const expected = { response: { deleted: true }, file: null };

		expect(result).toEqual(expected);
	});

	it('no file -> deleted=false', async () => {
		const { result: hook } = renderQueryHook(() => useDeleteCvFile());

		await act(() => hook.current.mutateAsync('cv1'));
		await waitFor(() => expect(hook.current.isSuccess).toBe(true)); // mutation state reaches the hook asynchronously

		const result = hook.current.data;
		const expected = { deleted: false };

		expect(result).toEqual(expected);
	});
});
