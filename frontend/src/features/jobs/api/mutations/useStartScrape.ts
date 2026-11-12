// POST /api/scrape – start pobierania nowych ofert (opcjonalnie tylko z wybranych portali).
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { jobKeys } from "@/features/jobs/api/keys";
import type { JobStartResult } from "@/features/jobs/types";
import type { SourceInfo } from "@/features/meta/types";
import { http } from "@/shared/lib/http";

export interface StartScrapeBody {
  only?: SourceInfo["key"][];
}

export function startScrape(body: StartScrapeBody = {}): Promise<JobStartResult> {
  return http.post<JobStartResult>("/scrape", body).then((r) => r.data);
}

export function useStartScrape() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body?: StartScrapeBody) => startScrape(body),
    // status z odpowiedzi trafia do cache – running=true włącza odpytywanie useJobStatus
    onSuccess: ({ started: _started, ...status }) => qc.setQueryData(jobKeys.status, status),
  });
}
