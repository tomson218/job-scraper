import { waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { offerKeys } from '@/features/offers/api/keys';
import { useOfferText } from '@/features/offers/api/queries/useOfferText';
import { renderQueryHook } from '@/test/render';
import { db } from '@/test/mockDb';

describe('useOfferText – the saved offer page text (TanStack Query)', () => {
	it('loads the text and stores it under offerKeys.text(uid)', async () => {
		db.offerTexts['u1'] = { text: 'Opis stanowiska', saved_at: '2026-11-20T10:00:00+00:00' };
		const { result: hook, client } = renderQueryHook(() => useOfferText('u1'));
		await waitFor(() => expect(hook.current.isSuccess).toBe(true));

		const result = client.getQueryData(offerKeys.text('u1'));
		const expected = { text: 'Opis stanowiska', saved_at: '2026-11-20T10:00:00+00:00' };

		expect(result).toEqual(expected);
	});

	it('does not request anything without a uid', () => {
		const { result: hook } = renderQueryHook(() => useOfferText(null));

		const result = hook.current.fetchStatus;
		const expected = 'idle';

		expect(result).toBe(expected);
	});

	it('reports an error when the text is not saved yet', async () => {
		const { result: hook } = renderQueryHook(() => useOfferText('missing'));
		await waitFor(() => expect(hook.current.isError).toBe(true));

		const result = hook.current.error?.message;
		const expected = 'the text of this offer has not been saved yet';

		expect(result).toBe(expected);
	});
});
