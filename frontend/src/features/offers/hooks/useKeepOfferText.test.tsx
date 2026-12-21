import { act, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { isTextKept, useKeepOfferText } from '@/features/offers/hooks/useKeepOfferText';
import { idleJob } from '@/test/fixtures';
import { renderQueryHook } from '@/test/render';
import { api } from '@/test/mockDb';
import { server } from '@/test/server';

/** Records the bodies of POST /api/alive. */
function recordAliveRequests() {
	const bodies: unknown[] = [];
	server.use(
		http.post(api('/alive'), async ({ request }) => {
			bodies.push(await request.json());
			return HttpResponse.json({ ...idleJob, running: true, started: true });
		}),
	);
	return bodies;
}

describe('isTextKept', () => {
	it.each([
		['applied', true],
		['interview', true],
		['new', false],
		['rejected', false],
		[undefined, false],
	] as const)('%s -> %s', (status, expected) => {
		const result = isTextKept(status);

		expect(result).toBe(expected);
	});
});

describe('useKeepOfferText – saving the offer text after applying', () => {
	it('starts a check of the applied offers only', async () => {
		const bodies = recordAliveRequests();
		const { result: hook } = renderQueryHook(() => useKeepOfferText());

		act(() => hook.current(['a'], 'rejected'));
		act(() => hook.current(['b', 'c'], 'applied'));
		await waitFor(() => expect(bodies).toHaveLength(1));

		const result = bodies;
		const expected = [{ uids: ['b', 'c'] }];

		expect(result).toEqual(expected);
	});
});
