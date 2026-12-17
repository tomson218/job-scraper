// POST /api/sections/<id>/offers – adds offers to a section (ones already in it are skipped).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invalidateSectionData } from '@/features/sections/api/keys';
import type { SectionOffers, SectionOffersResult } from '@/features/sections/types/section';
import { http } from '@/shared/lib/http/client';

export async function addToSection({ sectionId, uids }: SectionOffers): Promise<SectionOffersResult> {
	const response = await http.post<SectionOffersResult>(`/sections/${sectionId}/offers`, { uids });
	return response.data;
}

export function useAddToSection() {
	const qc = useQueryClient();
	return useMutation({ mutationFn: addToSection, onSuccess: () => invalidateSectionData(qc) });
}
