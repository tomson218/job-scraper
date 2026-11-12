// POST /api/seen – „Oznacz jako przejrzane”: wszystko, co jest teraz, przestaje być „nowe”.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { invalidateOfferData } from "@/features/offers/api/keys";
import { http } from "@/shared/lib/http";

export function markSeen(): Promise<{ last_seen_at: string }> {
  return http.post<{ last_seen_at: string }>("/seen").then((r) => r.data);
}

export function useMarkSeen() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: () => markSeen(), onSuccess: () => invalidateOfferData(qc) });
}
