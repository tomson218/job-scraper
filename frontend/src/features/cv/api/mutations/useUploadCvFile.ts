// POST /api/cv/<profile_id>/file – wgranie pliku CV (multipart, pole "file"); zastępuje poprzedni.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CvProfile, CvUploadResult } from "@/features/cv/types";
import { invalidateOfferData } from "@/features/offers/api/keys";
import { http } from "@/shared/lib/http";

export interface UploadCvFileVars {
  profileId: CvProfile["id"];
  file: File;
}

export function uploadCvFile({ profileId, file }: UploadCvFileVars): Promise<CvUploadResult> {
  const form = new FormData();
  form.append("file", file);
  return http.post<CvUploadResult>(`/cv/${encodeURIComponent(profileId)}/file`, form).then((r) => r.data);
}

export function useUploadCvFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: uploadCvFile,
    onSuccess: () => invalidateOfferData(qc), // „ma plik” przy ofertach (lista „Aplikuj”)
  });
}
