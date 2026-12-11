// GET /api/auth/me – the logged-in user, or null when nobody is logged in (401).
import { queryOptions, useQuery } from '@tanstack/react-query';
import { authKeys } from '@/features/auth/api/keys';
import type { User } from '@/features/auth/types/user';
import { http } from '@/shared/lib/http/client';
import { ApiError } from '@/shared/lib/http/errors';

const isUnauthorized = (e: unknown) => e instanceof ApiError && e.status === 401;

export async function fetchCurrentUser(signal?: AbortSignal): Promise<User | null> {
	try {
		const response = await http.get<User>('/auth/me', { signal });
		return response.data;
	} catch (e) {
		if (isUnauthorized(e)) return null;
		throw e;
	}
}

export const currentUserQueryOptions = () =>
	queryOptions({ queryKey: authKeys.me, queryFn: ({ signal }) => fetchCurrentUser(signal) });

export const useCurrentUser = () => useQuery(currentUserQueryOptions());
