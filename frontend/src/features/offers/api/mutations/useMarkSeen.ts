// POST /api/seen – „Oznacz jako przejrzane”: wszystko, co jest teraz, przestaje być „nowe”.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { invalidateOfferData } from "@/features/offers/api/keys";
import type { MarkSeenResult } from "@/features/offers/types";
import { http } from "@/shared/lib/http";

export function markSeen(): Promise<MarkSeenResult> {
  return http.post<MarkSeenResult>("/seen").then((r) => r.data);
}

export function useMarkSeen() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: () => markSeen(), onSuccess: () => invalidateOfferData(qc) });
}
