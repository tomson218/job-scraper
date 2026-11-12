import { useEffect, useRef } from "react";
import { useJobStatus } from "@/features/jobs/api/queries/useJobStatus";
import type { JobFinishedHandlers, JobStatus } from "@/features/jobs/types";

/**
 * Woła `onStart` przy każdym odczycie trwającego zadania i `onFinish` raz – w chwili,
 * gdy zadanie (pobieranie / sprawdzanie aktualności) się zakończy.
 */
export function useJobFinished({ onStart, onFinish }: JobFinishedHandlers) {
  const job: JobStatus | undefined = useJobStatus().data;
  const wasRunning = useRef<JobStatus["running"]>(false);
  const handlers = useRef<JobFinishedHandlers>({ onStart, onFinish });
  handlers.current = { onStart, onFinish };

  useEffect(() => {
    if (!job) return;
    if (job.running) {
      wasRunning.current = true;
      handlers.current.onStart?.();
    } else if (wasRunning.current) {
      wasRunning.current = false;
      handlers.current.onFinish(job);
    }
  }, [job]);
}

/** Ile nowych ofert przyniosło pobieranie. */
export const newOffersCount = (s: JobStatus) => Object.values(s.stats ?? {}).reduce((a, x) => a + (x.new ?? 0), 0);
