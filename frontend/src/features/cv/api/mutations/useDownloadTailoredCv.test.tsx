import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { fileNameFrom, useDownloadTailoredCv } from '@/features/cv/api/mutations/useDownloadTailoredCv';
import { configKeys } from '@/features/settings/api/keys';
import { makeConfig, makeCvDetails } from '@/test/settingsFixtures';
import { createTestQueryClient, renderQueryHook } from '@/test/render';
import { db } from '@/test/mockDb';

const withDetails = () => {
	db.config = {
		...db.config,
		cv_details: makeCvDetails({ full_name: 'Jan Kowalski', email: 'jan@example.com', experience: 'Analyst' }),
	};
};

describe('useDownloadTailoredCv – the tailored CV file', () => {
	it('returns the file with the name from the server and sends only the ticked skills', async () => {
		withDetails();
		const { result: hook } = renderQueryHook(() => useDownloadTailoredCv());

		const file = await act(() =>
			hook.current.mutateAsync({
				uid: 'c',
				body: { profile: 'cv1', skills: ['Python'], save_skills: false },
			}),
		);

		const result = { name: file.fileName, hasContent: file.blob.size > 0, sent: db.lastTailorRequest };
		const expected = {
			name: 'CV Jan Kowalski - Alfa.docx',
			hasContent: true,
			sent: { profile: 'cv1', skills: ['Python'], save_skills: false },
		};

		expect(result).toEqual(expected);
	});

	it('saving the ticked skills adds them to the profile and refreshes the settings', async () => {
		withDetails();
		const client = createTestQueryClient();
		client.setQueryData(configKeys.all, makeConfig());
		const { result: hook } = renderQueryHook(() => useDownloadTailoredCv(), { client });

		await act(() =>
			hook.current.mutateAsync({ uid: 'c', body: { profile: 'cv1', skills: ['Python'], save_skills: true } }),
		);

		const result = {
			profileSkills: db.config.cv_profiles[0].skills,
			configInvalidated: client.getQueryState(configKeys.all)?.isInvalidated,
		};
		const expected = { profileSkills: ['SQL', 'Python'], configInvalidated: true };

		expect(result).toEqual(expected);
	});

	it('an error from the server keeps its message although the answer was expected as a file', async () => {
		const { result: hook } = renderQueryHook(() => useDownloadTailoredCv());

		act(() => hook.current.mutate({ uid: 'c', body: { profile: 'cv1', skills: [], save_skills: false } }));
		await waitFor(() => expect(hook.current.isError).toBe(true));

		const result = hook.current.error?.message;
		const expected = 'fill in your details in My CVs first: full_name, email, experience';

		expect(result).toBe(expected);
	});

	it.each([
		['attachment; filename="CV Jan - Alfa.docx"', 'CV Jan - Alfa.docx'],
		['attachment; filename=CV.Jan.docx', 'CV.Jan.docx'],
		[undefined, 'CV.docx'],
	])('reads the file name from %s', (header, expected) => {
		const result = fileNameFrom(header);

		expect(result).toBe(expected);
	});
});
