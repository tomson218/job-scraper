import { act, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useExtractCvSkills } from '@/features/cv/api/mutations/useExtractCvSkills';
import { renderQueryHook } from '@/test/render';

describe('useExtractCvSkills – skills from CV text (TanStack Query)', () => {
	it('returns the skills recognised in the given text', async () => {
		const { result: hook } = renderQueryHook(() => useExtractCvSkills());

		await act(() => hook.current.mutateAsync('Pracowałem z Python, SQL i Power BI.'));
		await waitFor(() => expect(hook.current.isSuccess).toBe(true)); // mutation state reaches the hook asynchronously
		const first = { data: hook.current.data, variables: hook.current.variables };
		await act(() => hook.current.mutateAsync('React i TypeScript'));
		await waitFor(() => expect(hook.current.variables).toBe('React i TypeScript'));
		await waitFor(() => expect(hook.current.isSuccess).toBe(true)); // mutation state reaches the hook asynchronously

		const result = { first, second: hook.current.data };
		const expected = {
			first: {
				data: { skills: ['Python', 'SQL', 'Power BI'] },
				variables: 'Pracowałem z Python, SQL i Power BI.',
			},
			second: { skills: ['React', 'TypeScript'] },
		};

		expect(result).toEqual(expected);
	});
});
