// POST /api/auth/logout – revokes the refresh token, removes the token cookies, forgets the user's cached data.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { forgetUser } from '@/features/auth/common/forgetUser';
import { http } from '@/shared/lib/http/client';

export async function logout(): Promise<void> {
	await http.post('/auth/logout');
}

export function useLogout() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: logout,
		onSuccess: () => forgetUser(qc),
	});
}
