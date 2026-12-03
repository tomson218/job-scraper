import axios, { isAxiosError, isCancel, type AxiosInstance } from 'axios';
import { toApiError } from '@/shared/lib/http/errors';
import type { HttpClientOptions } from '@/shared/lib/http/types';

/** Creates a configured axios instance: baseURL, timeout, "a,b,c" params, errors -> ApiError. */
export function createHttpClient({ baseURL, timeout = 60_000 }: HttpClientOptions): AxiosInstance {
	const client = axios.create({
		baseURL,
		timeout, // export / CV-fit filter can take a while to compute
		headers: { Accept: 'application/json' },
		// arrays in params as "a,b,c" – the format the backend expects (sources, contracts, voi)
		paramsSerializer: { serialize: serializeParams },
	});

	client.interceptors.response.use(
		res => res,
		(err: unknown) => {
			if (isCancel(err)) return Promise.reject(err); // cancelled by TanStack Query – not converted
			return Promise.reject(isAxiosError(err) ? toApiError(err) : err);
		},
	);

	return client;
}

function serializeParams(params: Record<string, unknown> | URLSearchParams): string {
	if (params instanceof URLSearchParams) return params.toString();
	const p = new URLSearchParams();
	for (const [k, v] of Object.entries(params)) {
		if (v === undefined || v === null || v === '') continue;
		p.set(k, Array.isArray(v) ? v.join(',') : String(v));
	}
	return p.toString();
}
