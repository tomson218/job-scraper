// DELETE /api/sections/<id> – the section goes; its offers keep their status, star and note.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { invalidateSectionData } from '@/features/sections/api/keys';
import type { Section } from '@/features/sections/types/section';
import { http } from '@/shared/lib/http/client';

export async function deleteSection(id: Section['id']): Promise<void> {
	await http.delete(`/sections/${id}`);
}

export function useDeleteSection() {
	const qc = useQueryClient();
	return useMutation({ mutationFn: deleteSection, onSuccess: () => invalidateSectionData(qc) });
}
