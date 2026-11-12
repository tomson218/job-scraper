import { useEffect, useRef } from "react";
import { useJobStatus } from "@/features/jobs/api/queries/useJobStatus";
import type { JobStatus } from "@/features/jobs/types";

/**
 * Woła `onStart` przy każdym odczycie trwającego zadania i `onFinish` raz – w chwili,
 * gdy zadanie (pobieranie / sprawdzanie aktualności) się zakończy.
 */
export function useJobFinished({ onStart, onFinish }: { onStart?: () => void; onFinish: (s: JobStatus) => void }) {
  const job = useJobStatus().data;
  const wasRunning = useRef(false);
  const handlers = useRef({ onStart, onFinish });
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
