import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useUploadCvFile } from '@/features/cv/api/mutations/useUploadCvFile';
import { metaKeys } from '@/features/meta/api/keys';
import { useConfig } from '@/features/settings/api/queries/useConfig';
import { makeMeta } from '@/test/fixtures';
import { createTestQueryClient, renderQueryHook } from '@/test/render';

describe('useUploadCvFile – uploading a CV file (TanStack Query)', () => {
	it('returns file info and skills from its content; the file shows up on the profile in the config', async () => {
		const client = createTestQueryClient();
		client.setQueryData(metaKeys.all, makeMeta());
		const { result: hook } = renderQueryHook(() => ({ config: useConfig(), upload: useUploadCvFile() }), {
			client,
		});
		await waitFor(() => expect(hook.current.config.data?.cv_profiles[0].file).toBeNull());
		const file = new File(['python sql docker'], 'Moje CV.pdf', { type: 'application/pdf' });

		await act(() => hook.current.upload.mutateAsync({ profileId: 'cv1', file }));
		await waitFor(() => expect(hook.current.upload.isSuccess).toBe(true)); // mutation state reaches the hook asynchronously
		const metaInvalidated = client.getQueryState(metaKeys.all)?.isInvalidated; // "has file" on offers
		await act(() => hook.current.config.refetch());
		await waitFor(() => expect(hook.current.config.data!.cv_profiles[0].file?.name).toBe('Moje CV.pdf'));

		const uploaded = hook.current.upload.data!;
		const result = {
			file: { name: uploaded.file.name, size: uploaded.file.size },
			skills: uploaded.skills,
			metaInvalidated,
			profileFile: hook.current.config.data!.cv_profiles[0].file?.name,
		};
		const expected = {
			file: { name: 'Moje CV.pdf', size: 17 },
			skills: ['Python', 'SQL', 'Docker'],
			metaInvalidated: true,
			profileFile: 'Moje CV.pdf',
		};

		expect(result).toEqual(expected);
	});

	it('rejected file type -> mutation.error with the backend message', async () => {
		const { result: hook } = renderQueryHook(() => useUploadCvFile());

		act(() => hook.current.mutate({ profileId: 'cv1', file: new File(['MZ'], 'virus.exe') }));
		await waitFor(() => expect(hook.current.isError).toBe(true));

		const result = hook.current.error?.message;
		const expected = /nieobsługiwany typ pliku/;

		expect(result).toMatch(expected);
	});
});
