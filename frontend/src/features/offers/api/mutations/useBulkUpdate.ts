// POST /api/offers/bulk – przeniesienie wielu ofert do sekcji / gwiazdka dla wielu ofert.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { invalidateOfferData } from "@/features/offers/api/keys";
import type { BulkUpdate, BulkUpdateResult } from "@/features/offers/types";
import { http } from "@/shared/lib/http";

export function bulkUpdate(body: BulkUpdate): Promise<BulkUpdateResult> {
  return http.post<BulkUpdateResult>("/offers/bulk", body).then((r) => r.data);
}

export function useBulkUpdate() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: bulkUpdate, onSuccess: () => invalidateOfferData(qc) });
}
