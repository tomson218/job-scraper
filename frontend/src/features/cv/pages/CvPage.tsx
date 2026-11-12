import { useState } from "react";
import { Loader2, RotateCcw, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/shared/components/ui/button";
import { PageHeader, PageState } from "@/shared/components/Page";
import { CvEditor } from "@/features/cv/components/CvEditor";
import type { CvProfile } from "@/features/cv/types";
import { useSaveConfig } from "@/features/settings/api/mutations/useSaveConfig";
import { useConfig } from "@/features/settings/api/queries/useConfig";

/** Widok /cv – profile CV z plikami. Przy każdej ofercie panel pokazuje, które CV pasuje najlepiej. */
export function CvPage() {
  const cfg = useConfig();
  return (
    <main className="mx-auto max-w-6xl px-4 pb-24 sm:px-7">
      <PageHeader title="Moje CV"
        description="Do 20 profili z plikami CV (PDF, DOCX, TXT). Przy każdej ofercie widać, które CV pasuje najlepiej – przycisk „Aplikuj”." />
      {cfg.data
        // bez `key` zależnego od danych: po zapisie formularz NIE montuje się od nowa – inaczej przepada
        // onSuccess z mutate() (powiadomienie „Zapisano”); „Cofnij zmiany” wraca do ostatnio zapisanych danych
        ? <CvForm initial={cfg.data.cv_profiles} />
        : <PageState error={cfg.error} />}
    </main>
  );
}

function CvForm({ initial }: { initial: CvProfile[] }) {
  const save = useSaveConfig();
  const [profiles, setProfiles] = useState<CvProfile[]>(() => structuredClone(initial));

  const submit = () =>
    // tylko profile CV – reszta ustawień zostaje bez zmian
    save.mutate({ cv_profiles: profiles }, {
      onSuccess: () => toast.success("Zapisano profile CV"),
      onError: (e) => toast.error("Nie zapisano: " + e.message),
    });

  return (
    <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <CvEditor profiles={profiles} update={(fn) => setProfiles(fn)} />
      <footer className="sticky bottom-0 -mx-4 flex justify-end gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur sm:-mx-7 sm:px-7">
        <Button type="button" variant="outline" onClick={() => setProfiles(structuredClone(initial))}>
          <RotateCcw /> Cofnij zmiany
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? <Loader2 className="animate-spin" /> : <Save />} Zapisz
        </Button>
      </footer>
    </form>
  );
}
