import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { configKeys } from '@/features/settings/api/keys';
import { renderRoute } from '@/test/render';
import { api, db } from '@/test/mockDb';
import { server } from '@/test/server';

describe('SessionExpiryListener – the refresh token is no longer valid', () => {
	it('sends the user to /login and forgets their cached data', async () => {
		const { client, location } = renderRoute('/settings');
		await screen.findByDisplayValue(/C#\|\.NET/);
		// the server no longer accepts the tokens: the API, /auth/me and /auth/refresh answer 401
		db.user = null;
		server.use(http.get(api('/config'), () => HttpResponse.json({ error: 'log in first' }, { status: 401 })));

		await client.refetchQueries({ queryKey: configKeys.all }).catch(() => null);
		await screen.findByRole('heading', { name: 'Log in' });

		const result = { path: location(), config: client.getQueryData(configKeys.all) };
		const expected = { path: '/login', config: undefined };

		expect(result).toEqual(expected);
	});
});
