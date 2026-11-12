import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Outlet, useNavigate } from "react-router";
import { JobProgress } from "@/features/jobs/components/JobProgress";
import { newOffersCount, useJobFinished } from "@/features/jobs/hooks/useJobFinished";
import { invalidateOfferData } from "@/features/offers/api/keys";
import { lastOffersPathFor } from "@/features/offers/filters/lastPath";
import { Header } from "@/app/Header";
import type { JobStatus } from "@/features/jobs/types";

/** Wspólny układ wszystkich widoków: nagłówek, postęp zadania w tle, bieżący widok (<Outlet />). */
export function AppLayout() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [progressVisible, setProgressVisible] = useState<boolean>(false);

  // Zadanie trwa -> pokaż postęp. Koniec: odśwież dane, a przy nowych ofertach przejdź do zakładki „Nowe”.
  useJobFinished({
    onStart: () => setProgressVisible(true),
    onFinish: (job: JobStatus) => {
      invalidateOfferData(qc);
      if (newOffersCount(job)) navigate(lastOffersPathFor("fresh"));
    },
  });

  return (
    <>
      <Header />
      {progressVisible && <JobProgress />}
      <Outlet />
    </>
  );
}
