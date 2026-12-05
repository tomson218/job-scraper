// DELETE /api/cv/<profile_id>/file – deletes the profile's CV file (the profile itself stays).
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CvProfile } from '@/features/cv/types/cvProfile';
import type { DeleteCvFileResult } from '@/features/cv/types/requests';
import { invalidateOfferData } from '@/features/offers/api/keys';
import { http } from '@/shared/lib/http/client';

export async function deleteCvFile(profileId: CvProfile['id']): Promise<DeleteCvFileResult> {
	const response = await http.delete<DeleteCvFileResult>(`/cv/${encodeURIComponent(profileId)}/file`);
	return response.data;
}

export function useDeleteCvFile() {
	const qc = useQueryClient();
	return useMutation({ mutationFn: deleteCvFile, onSuccess: () => invalidateOfferData(qc) });
}
