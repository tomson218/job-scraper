import { describe, expect, it, vi } from 'vitest';

// API address configuration (frontend/.env) – the HTTP client itself is not tested here; requests are tested through
// the TanStack Query hooks.
describe('config/env – VITE_API_BASE_URL', () => {
	it('reads the API address from frontend/.env', async () => {
		const result = (await import('@/shared/config/env')).API_BASE_URL;
		const expected = import.meta.env.VITE_API_BASE_URL;

		expect(result).toBe(expected);
	});

	it('without VITE_API_BASE_URL -> a readable error at startup', async () => {
		vi.stubEnv('VITE_API_BASE_URL', '');
		vi.resetModules();

		const result = import('@/shared/config/env');
		const expected = /VITE_API_BASE_URL/;

		await expect(result).rejects.toThrow(expected);
	});

	it('trims the trailing slash', async () => {
		vi.stubEnv('VITE_API_BASE_URL', 'http://host/api//');
		vi.resetModules();

		const result = (await import('@/shared/config/env')).API_BASE_URL;
		const expected = 'http://host/api';

		expect(result).toBe(expected);
	});
});
