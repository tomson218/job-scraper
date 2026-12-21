// What the backend's OAuth callback put in the Settings address: ?google=connected&email=... or ?google=error&message=...

export type CallbackResult = { kind: 'connected'; email: string } | { kind: 'error'; message: string };

const CALLBACK_PARAMS = ['google', 'email', 'message'];

const isConnected = (search: URLSearchParams) => search.get('google') === 'connected';
const isFailed = (search: URLSearchParams) => search.get('google') === 'error';

export function readCallback(search: URLSearchParams): CallbackResult | null {
	if (isConnected(search)) return { kind: 'connected', email: search.get('email') ?? '' };
	if (isFailed(search)) return { kind: 'error', message: search.get('message') ?? '' };
	return null;
}

/** The address without the callback's parameters (the notice is shown once). */
export function withoutCallback(search: URLSearchParams): URLSearchParams {
	const next = new URLSearchParams(search);
	CALLBACK_PARAMS.forEach(key => next.delete(key));
	return next;
}
