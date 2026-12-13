// "The session has ended" signal: the HTTP client could not refresh the access token (refresh token missing,
// expired or revoked). The auth feature listens and sends the user to /login.

type Listener = () => void;

const listeners = new Set<Listener>();

/** Subscribes; returns the function that unsubscribes (fits useEffect). */
export function onSessionExpired(listener: Listener): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function notifySessionExpired(): void {
	listeners.forEach(listener => listener());
}
