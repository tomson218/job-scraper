import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { cvKeys } from '@/features/cv/api/keys';
import { useTailoredCvPreview } from '@/features/cv/api/queries/useTailoredCvPreview';
import { makeCvDetails, makeTailoredCvPreview } from '@/test/settingsFixtures';
import { renderQueryHook } from '@/test/render';
import { db } from '@/test/mockDb';

describe('useTailoredCvPreview – what a CV for the offer would contain', () => {
	it('loads the preview for the chosen profile and stores it under cvKeys.tailor', async () => {
		db.config = {
			...db.config,
			cv_details: makeCvDetails({ full_name: 'Jan', email: 'jan@example.com', experience: 'x' }),
		};
		const { result: hook, client } = renderQueryHook(() => useTailoredCvPreview('c', 'cv2'));
		await waitFor(() => expect(hook.current.isSuccess).toBe(true));

		const result = client.getQueryData(cvKeys.tailor('c', 'cv2'));
		const expected = makeTailoredCvPreview({ profile: 'cv2' });

		expect(result).toEqual(expected);
	});

	it('lists the personal details still missing', async () => {
		const { result: hook } = renderQueryHook(() => useTailoredCvPreview('c', 'cv1'));
		await waitFor(() => expect(hook.current.isSuccess).toBe(true));

		const result = hook.current.data?.missing_details;
		const expected = ['full_name', 'email', 'experience'];

		expect(result).toEqual(expected);
	});

	it('loads nothing while the dialog is closed (uid null)', () => {
		const { result: hook } = renderQueryHook(() => useTailoredCvPreview(null, 'cv1'));

		const result = hook.current.fetchStatus;
		const expected = 'idle';

		expect(result).toBe(expected);
	});
});
