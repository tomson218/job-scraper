// POST /api/auth/login – starts a session; the user lands in the auth cache, so guarded views open.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authKeys } from '@/features/auth/api/keys';
import type { Credentials } from '@/features/auth/types/credentials';
import type { User } from '@/features/auth/types/user';
import { http } from '@/shared/lib/http/client';

export async function login(credentials: Credentials): Promise<User> {
	const response = await http.post<User>('/auth/login', credentials);
	return response.data;
}

export function useLogin() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: login,
		onSuccess: user => qc.setQueryData(authKeys.me, user),
	});
}
