import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { http } from "@/shared/lib/http";
import type { JobStatus } from "@/features/jobs/types";

export const jobsApi = {
  status: () => http.get<JobStatus>("/scrape/status").then((r) => r.data),
  startScrape: (body: { only?: string[] } = {}) => http.post<JobStatus>("/scrape", body).then((r) => r.data),
  startAlive: (uids?: string[]) => http.post<JobStatus>("/alive", uids ? { uids } : {}).then((r) => r.data),
  stop: () => http.post<{ stopping: boolean }>("/scrape/stop").then((r) => r.data),
};

export const jobKeys = {
  status: ["job-status"] as const,
};

/** Status pobierania / sprawdzania aktualności – odpytywany co 1,2 s, dopóki zadanie trwa. */
export const useJobStatus = () =>
  useQuery({
    queryKey: jobKeys.status,
    queryFn: jobsApi.status,
    refetchInterval: (q) => (q.state.data?.running ? 1200 : false),
    refetchOnWindowFocus: false,
  });

function useStartJob<V>(start: (v: V) => Promise<JobStatus>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: start,
    onSuccess: (s) => qc.setQueryData(jobKeys.status, s), // running=true włącza odpytywanie
  });
}

/** Pobierz nowe oferty (opcjonalnie tylko z wybranych portali). */
export const useStartScrape = () => useStartJob((v: { only?: string[] } | void) => jobsApi.startScrape(v ?? {}));

/** Sprawdź aktualność: wszystkich „do sprawdzenia” albo podanych ofert. */
export const useStartAlive = () => useStartJob((uids: string[] | void) => jobsApi.startAlive(uids ?? undefined));

export const useStopJob = () =>
  useMutation({ mutationFn: jobsApi.stop });
