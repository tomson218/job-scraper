// POST /api/sections – a new empty section.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { sectionKeys } from '@/features/sections/api/keys';
import type { Section, SectionName } from '@/features/sections/types/section';
import { http } from '@/shared/lib/http/client';

export async function createSection(body: SectionName): Promise<Section> {
	const response = await http.post<Section>('/sections', body);
	return response.data;
}

export function useCreateSection() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: createSection,
		onSuccess: () => qc.invalidateQueries({ queryKey: sectionKeys.all }),
	});
}
