// JWT cookies: the CSRF header for requests that change something, and "401 -> refresh the access token -> repeat".
import { isAxiosError, type AxiosInstance, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios';
import { readCookie } from '@/shared/lib/http/cookies';
import { notifySessionExpired } from '@/shared/lib/http/sessionEvents';

export const REFRESH_PATH = '/auth/refresh';
export const CSRF_HEADER = 'X-CSRF-TOKEN';
/** requests whose 401 is an answer in itself – refreshing would not help (or would loop) */
const NO_REFRESH_PATHS = ['/auth/login', '/auth/register', '/auth/logout', REFRESH_PATH];
const SAFE_METHODS = ['get', 'head', 'options'];

const isRefreshCall = (config: InternalAxiosRequestConfig) => config.url === REFRESH_PATH;
const isSafeMethod = (config: InternalAxiosRequestConfig) => SAFE_METHODS.includes(config.method ?? 'get');
const isUnauthorized = (status?: number) => status === 401;
const isRefreshable = (config: InternalAxiosRequestConfig) => !NO_REFRESH_PATHS.includes(config.url ?? '');

/** Request interceptor: double-submit CSRF – the readable csrf_* cookie goes back in the X-CSRF-TOKEN header. */
export function withCsrfHeader(config: InternalAxiosRequestConfig): InternalAxiosRequestConfig {
	if (isSafeMethod(config)) return config;
	const csrf = readCookie(isRefreshCall(config) ? 'csrf_refresh_token' : 'csrf_access_token');
	if (csrf) config.headers.set(CSRF_HEADER, csrf);
	return config;
}

/**
 * Response error interceptor: on 401 refreshes the access token once (parallel requests share one refresh) and
 * repeats the request. When refreshing fails the session is over – notifySessionExpired() and the original error.
 */
export function refreshOnUnauthorized(client: AxiosInstance) {
	const retried = new WeakSet<InternalAxiosRequestConfig>();
	let refreshing: Promise<boolean> | null = null;

	const refresh = (): Promise<boolean> => {
		refreshing ??= client
			.post(REFRESH_PATH)
			.then(() => true)
			.catch(() => false)
			.finally(() => {
				refreshing = null;
			});
		return refreshing;
	};

	const canRetry = (config: InternalAxiosRequestConfig) => isRefreshable(config) && !retried.has(config);

	return async (err: unknown): Promise<AxiosResponse> => {
		if (!isAxiosError(err) || !err.config) throw err;
		if (!isUnauthorized(err.response?.status)) throw err;
		if (!canRetry(err.config)) throw err;
		retried.add(err.config);
		const refreshed = await refresh();
		if (!refreshed) {
			notifySessionExpired();
			throw err;
		}
		return client.request(err.config);
	};
}
