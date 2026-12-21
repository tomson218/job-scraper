// GET /api/google/status – is the OAuth client there, is the account connected, which address.
import { useQuery } from '@tanstack/react-query';
import { googleKeys } from '@/features/google/api/keys';
import type { GoogleStatus } from '@/features/google/types/googleStatus';
import { http } from '@/shared/lib/http/client';

export async function fetchGoogleStatus(signal?: AbortSignal): Promise<GoogleStatus> {
	const response = await http.get<GoogleStatus>('/google/status', { signal });
	return response.data;
}

export const useGoogleStatus = () =>
	useQuery({ queryKey: googleKeys.status(), queryFn: ({ signal }) => fetchGoogleStatus(signal) });
