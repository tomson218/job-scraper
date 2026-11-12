// DELETE /api/cv/<profile_id>/file – usunięcie pliku CV profilu (sam profil zostaje).
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CvProfile } from "@/features/cv/types";
import { invalidateOfferData } from "@/features/offers/api/keys";
import { http } from "@/shared/lib/http";

export function deleteCvFile(profileId: CvProfile["id"]): Promise<{ deleted: boolean }> {
  return http.delete<{ deleted: boolean }>(`/cv/${encodeURIComponent(profileId)}/file`).then((r) => r.data);
}

export function useDeleteCvFile() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: deleteCvFile, onSuccess: () => invalidateOfferData(qc) });
}
