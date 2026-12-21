// POST /api/google/connect – Google's consent link; the browser then goes there.
import { useMutation } from '@tanstack/react-query';
import type { ConnectGoogleResult } from '@/features/google/types/googleStatus';
import { http } from '@/shared/lib/http/client';

export async function connectGoogle(): Promise<ConnectGoogleResult> {
	const response = await http.post<ConnectGoogleResult>('/google/connect');
	return response.data;
}

/** `go` is replaced in tests (jsdom cannot leave the page). */
export const useConnectGoogle = (go: (url: string) => void = url => window.location.assign(url)) =>
	useMutation({ mutationFn: connectGoogle, onSuccess: r => go(r.url) });
