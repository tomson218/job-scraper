// DELETE /api/google/connection – revokes the access and forgets the tokens and suggestions.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { googleKeys } from '@/features/google/api/keys';
import { http } from '@/shared/lib/http/client';

export async function disconnectGoogle(): Promise<void> {
	await http.delete('/google/connection');
}

export function useDisconnectGoogle() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: disconnectGoogle,
		onSettled: () => qc.invalidateQueries({ queryKey: googleKeys.all }),
	});
}
