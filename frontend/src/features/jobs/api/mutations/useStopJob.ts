// POST /api/scrape/stop – zatrzymanie zadania po bieżącym zapytaniu.
import { useMutation } from "@tanstack/react-query";
import { http } from "@/shared/lib/http";

export function stopJob(): Promise<{ stopping: boolean }> {
  return http.post<{ stopping: boolean }>("/scrape/stop").then((r) => r.data);
}

export const useStopJob = () => useMutation({ mutationFn: () => stopJob() });
