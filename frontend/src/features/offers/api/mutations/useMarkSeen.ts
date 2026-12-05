// POST /api/seen – "Oznacz jako przejrzane" (mark as seen): everything there is now stops being "new".
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invalidateOfferData } from '@/features/offers/api/keys';
import type { MarkSeenResult } from '@/features/offers/types/requests';
import { http } from '@/shared/lib/http/client';

export async function markSeen(): Promise<MarkSeenResult> {
	const response = await http.post<MarkSeenResult>('/seen');
	return response.data;
}

export function useMarkSeen() {
	const qc = useQueryClient();
	return useMutation({ mutationFn: () => markSeen(), onSuccess: () => invalidateOfferData(qc) });
}
