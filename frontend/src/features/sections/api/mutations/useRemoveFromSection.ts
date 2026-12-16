// POST /api/sections/<id>/offers/remove – takes offers out of one section.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invalidateSectionData } from '@/features/sections/api/keys';
import type { SectionOffers, SectionOffersResult } from '@/features/sections/types/section';
import { http } from '@/shared/lib/http/client';

export async function removeFromSection({ sectionId, uids }: SectionOffers): Promise<SectionOffersResult> {
	const response = await http.post<SectionOffersResult>(`/sections/${sectionId}/offers/remove`, { uids });
	return response.data;
}

export function useRemoveFromSection() {
	const qc = useQueryClient();
	return useMutation({ mutationFn: removeFromSection, onSuccess: () => invalidateSectionData(qc) });
}
