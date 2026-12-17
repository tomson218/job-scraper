// PATCH /api/sections/<id> – a new name (the offers stay).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { sectionKeys } from '@/features/sections/api/keys';
import type { Section, SectionName } from '@/features/sections/types/section';
import { http } from '@/shared/lib/http/client';

export async function renameSection({ id, name }: Pick<Section, 'id'> & SectionName): Promise<Section> {
	const response = await http.patch<Section>(`/sections/${id}`, { name });
	return response.data;
}

export function useRenameSection() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: renameSection,
		onSuccess: () => qc.invalidateQueries({ queryKey: sectionKeys.all }),
	});
}
