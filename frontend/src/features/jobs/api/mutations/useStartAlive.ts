// POST /api/alive – sprawdzanie, czy oferty nadal wiszą (wszystkie „do sprawdzenia” albo podane, max 2000).
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { jobKeys } from "@/features/jobs/api/keys";
import type { JobStartResult } from "@/features/jobs/types";
import type { Offer } from "@/features/offers/types";
import { http } from "@/shared/lib/http";

export const MAX_ALIVE_UIDS = 2000;

export function startAlive(uids?: Offer["uid"][]): Promise<JobStartResult> {
  return http.post<JobStartResult>("/alive", uids ? { uids: uids.slice(0, MAX_ALIVE_UIDS) } : {}).then((r) => r.data);
}

export function useStartAlive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (uids?: Offer["uid"][]) => startAlive(uids),
    onSuccess: ({ started: _started, ...status }) => qc.setQueryData(jobKeys.status, status),
  });
}
