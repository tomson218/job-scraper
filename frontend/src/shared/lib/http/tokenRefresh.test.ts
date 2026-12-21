import { http as mock, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { http } from '@/shared/lib/http/client';
import { ApiError } from '@/shared/lib/http/errors';
import { onSessionExpired } from '@/shared/lib/http/sessionEvents';
import { CSRF_HEADER } from '@/shared/lib/http/tokenRefresh';
import { api } from '@/test/mockDb';
import { server } from '@/test/server';

const clearCookie = (name: string) => (document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`);

/** GET /meta answers 401 until the access token has been refreshed; counts the refresh calls. */
function expiredAccessToken({ refreshWorks }: { refreshWorks: boolean }) {
	const state = { refreshed: false, refreshCalls: 0 };
	server.use(
		mock.get(api('/meta'), () =>
			state.refreshed
				? HttpResponse.json({ ok: true })
				: HttpResponse.json({ error: 'session expired' }, { status: 401 }),
		),
		mock.post(api('/auth/refresh'), () => {
			state.refreshCalls += 1;
			state.refreshed = refreshWorks;
			return refreshWorks
				? HttpResponse.json({ id: 1 })
				: HttpResponse.json({ error: 'log in first' }, { status: 401 });
		}),
	);
	return state;
}

describe('HTTP client – JWT cookies', () => {
	afterEach(() => ['csrf_access_token', 'csrf_refresh_token'].forEach(clearCookie));

	it('refreshes an expired access token and repeats the request', async () => {
		const state = expiredAccessToken({ refreshWorks: true });

		const response = await http.get('/meta');

		const result = { data: response.data, refreshCalls: state.refreshCalls };
		const expected = { data: { ok: true }, refreshCalls: 1 };

		expect(result).toEqual(expected);
	});

	it('parallel requests share one refresh', async () => {
		const state = expiredAccessToken({ refreshWorks: true });

		await Promise.all([http.get('/meta'), http.get('/meta'), http.get('/meta')]);

		const result = state.refreshCalls;
		const expected = 1;

		expect(result).toBe(expected);
	});

	it('when refreshing fails: the original 401 error and the "session expired" signal', async () => {
		expiredAccessToken({ refreshWorks: false });
		const listener = vi.fn();
		const unsubscribe = onSessionExpired(listener);

		const error = await http.get('/meta').catch((e: unknown) => e);
		unsubscribe();

		const result = {
			isApiError: error instanceof ApiError,
			status: (error as ApiError).status,
			signals: listener.mock.calls.length,
		};
		const expected = { isApiError: true, status: 401, signals: 1 };

		expect(result).toEqual(expected);
	});

	it('a wrong password at login is not "fixed" by refreshing', async () => {
		const state = expiredAccessToken({ refreshWorks: true });
		server.use(mock.post(api('/auth/login'), () => HttpResponse.json({ error: 'wrong' }, { status: 401 })));

		await http.post('/auth/login', {}).catch(() => null);

		const result = state.refreshCalls;
		const expected = 0;

		expect(result).toBe(expected);
	});

	it('sends the CSRF cookie value with changes (refresh: the refresh one), never with GET', async () => {
		document.cookie = 'csrf_access_token=access-csrf; path=/';
		document.cookie = 'csrf_refresh_token=refresh-csrf; path=/';
		const seen: Record<string, string | null> = {};
		const record =
			(name: string) =>
			({ request }: { request: Request }) => {
				seen[name] = request.headers.get(CSRF_HEADER);
				return HttpResponse.json({});
			};
		server.use(
			mock.get(api('/meta'), record('get')),
			mock.post(api('/seen'), record('post')),
			mock.post(api('/auth/refresh'), record('refresh')),
		);

		await http.get('/meta');
		await http.post('/seen');
		await http.post('/auth/refresh');

		const result = seen;
		const expected = { get: null, post: 'access-csrf', refresh: 'refresh-csrf' };

		expect(result).toEqual(expected);
	});
});
