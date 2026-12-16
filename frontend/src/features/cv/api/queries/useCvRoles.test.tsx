import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { cvKeys } from '@/features/cv/api/keys';
import { useCvRoles } from '@/features/cv/api/queries/useCvRoles';
import { db } from '@/test/server';
import { renderQueryHook } from '@/test/render';

describe('useCvRoles – job titles to tick in the CV profiles', () => {
	it('lists the first variant of every phrase, then the titles of the profiles', async () => {
		db.config = { ...db.config, keywords: ['Data Analyst|Analityk danych', 'SQL'] };
		const { result: hook } = renderQueryHook(() => useCvRoles());
		await waitFor(() => expect(hook.current.isSuccess).toBe(true));

		const result = hook.current.data;
		const expected = { roles: ['Data Analyst', 'SQL', 'Data Engineer'], max_roles: 40, max_length: 80 };

		expect(result).toEqual(expected);
	});

	it('stores the data under cvKeys.roles', async () => {
		const { result: hook, client } = renderQueryHook(() => useCvRoles());
		await waitFor(() => expect(hook.current.isSuccess).toBe(true));

		const result = client.getQueryData(cvKeys.roles());
		const expected = hook.current.data;

		expect(result).toEqual(expected);
	});
});
