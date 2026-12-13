// POST /api/offers/<uid>/followup – after applying: reminder sent / rejection / interview invitation.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invalidateOfferData } from '@/features/offers/api/keys';
import type { Offer } from '@/features/offers/types/offer';
import type { FollowupAction, PatchOfferResult } from '@/features/offers/types/requests';
import { http } from '@/shared/lib/http/client';

export async function postFollowup(uid: Offer['uid'], action: FollowupAction): Promise<PatchOfferResult> {
	const response = await http.post<PatchOfferResult>(`/offers/${encodeURIComponent(uid)}/followup`, { action });
	return response.data;
}

export function useFollowup() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: ({ uid, action }: { uid: Offer['uid']; action: FollowupAction }) => postFollowup(uid, action),
		onSuccess: () => invalidateOfferData(qc),
	});
}
