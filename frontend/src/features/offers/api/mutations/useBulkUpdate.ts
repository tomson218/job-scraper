// POST /api/offers/bulk – moving many offers to a section / starring many offers.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invalidateOfferData } from '@/features/offers/api/keys';
import type { BulkUpdate, BulkUpdateResult } from '@/features/offers/types/requests';
import { http } from '@/shared/lib/http/client';

export async function bulkUpdate(body: BulkUpdate): Promise<BulkUpdateResult> {
	const response = await http.post<BulkUpdateResult>('/offers/bulk', body);
	return response.data;
}

export function useBulkUpdate() {
	const qc = useQueryClient();
	return useMutation({ mutationFn: bulkUpdate, onSuccess: () => invalidateOfferData(qc) });
}
