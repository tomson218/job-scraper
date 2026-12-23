// PATCH /api/admin/offers/<uid> – an admin corrects the shared fields of an offer (every account sees the change).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invalidateOfferData } from '@/features/offers/api/keys';
import type { Offer } from '@/features/offers/types/offer';
import type { EditOfferResult, OfferEdit } from '@/features/offers/types/requests';
import { http } from '@/shared/lib/http/client';

export async function editOffer(uid: Offer['uid'], edit: OfferEdit): Promise<EditOfferResult> {
	const response = await http.patch<EditOfferResult>(`/admin/offers/${encodeURIComponent(uid)}`, edit);
	return response.data;
}

/** Saves the correction, then refetches the lists and counters (monthly pay and voivodeships are computed again). */
export function useEditOffer() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: ({ uid, edit }: { uid: Offer['uid']; edit: OfferEdit }) => editOffer(uid, edit),
		onSuccess: () => invalidateOfferData(qc),
	});
}
