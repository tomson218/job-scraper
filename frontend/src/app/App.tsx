import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { JobProgress, newOffersCount, useJobFinished } from "@/features/jobs";
import { OfferFilters, OfferList, OfferTabs, exportXlsxUrl, invalidateOfferData, toParams, useFilters } from "@/features/offers";
import { SettingsDialog } from "@/features/settings";
import { Header } from "@/app/Header";

export default function App() {
  const qc = useQueryClient();
  const { filters, update, clear } = useFilters();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [progressVisible, setProgressVisible] = useState(false);

  // Koniec pobierania / sprawdzania: odśwież dane, a przy nowych ofertach przejdź do zakładki „Nowe”.
  useJobFinished({
    onStart: () => setProgressVisible(true),
    onFinish: (job) => {
      if (newOffersCount(job) && filters.status !== "fresh") update({ status: "fresh" });
      invalidateOfferData(qc);
    },
  });

  return (
    <>
      <Header excelHref={exportXlsxUrl(toParams(filters))}
        onOpenSettings={() => setSettingsOpen(true)} onJobStarted={() => setProgressVisible(true)} />
      {progressVisible && <JobProgress />}
      <OfferTabs value={filters.status} onChange={(status) => update({ status })} />
      <OfferFilters filters={filters} update={update} clear={clear} />
      <OfferList filters={filters} onJobStarted={() => setProgressVisible(true)} />
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}
