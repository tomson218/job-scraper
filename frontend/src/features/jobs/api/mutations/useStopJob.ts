// POST /api/scrape/stop – zatrzymanie zadania po bieżącym zapytaniu.
import { useMutation } from "@tanstack/react-query";
import type { StopJobResult } from "@/features/jobs/types";
import { http } from "@/shared/lib/http";

export function stopJob(): Promise<StopJobResult> {
  return http.post<StopJobResult>("/scrape/stop").then((r) => r.data);
}

export const useStopJob = () => useMutation({ mutationFn: () => stopJob() });
