// POST /api/auth/register – creates an account and logs it in straight away.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authKeys } from '@/features/auth/api/keys';
import type { Credentials } from '@/features/auth/types/credentials';
import type { User } from '@/features/auth/types/user';
import { http } from '@/shared/lib/http/client';

export async function register(credentials: Credentials): Promise<User> {
	const response = await http.post<User>('/auth/register', credentials);
	return response.data;
}

export function useRegister() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: register,
		onSuccess: user => qc.setQueryData(authKeys.me, user),
	});
}
