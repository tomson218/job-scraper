// POST /api/cv/<profile_id>/file – uploads a CV file (multipart, field "file"); replaces the previous one.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CvUploadResult } from '@/features/cv/types/cvProfile';
import type { UploadCvFileVars } from '@/features/cv/types/requests';
import { invalidateOfferData } from '@/features/offers/api/keys';
import { http } from '@/shared/lib/http/client';

export function uploadCvFile({ profileId, file }: UploadCvFileVars): Promise<CvUploadResult> {
	const form = new FormData();
	form.append('file', file);
	return http.post<CvUploadResult>(`/cv/${encodeURIComponent(profileId)}/file`, form).then(r => r.data);
}

export function useUploadCvFile() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: uploadCvFile,
		onSuccess: () => invalidateOfferData(qc), // "has file" on offers (the "Aplikuj" list)
	});
}
