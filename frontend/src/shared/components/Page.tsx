// Wspólne elementy widoków (stron) routera.
import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";

/** Nagłówek widoku: tytuł (h2 – h1 jest w nagłówku aplikacji), opis i opcjonalne akcje. */
export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3 py-5">
      <hgroup>
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </hgroup>
      {actions}
    </header>
  );
}

/** Ładowanie albo błąd danych widoku. */
export function PageState({ error }: { error?: Error | null }) {
  return (
    <p className="flex items-center gap-2 py-10 text-muted-foreground" role={error ? "alert" : "status"}>
      {error ? `Nie udało się wczytać danych: ${error.message}` : <><Loader2 className="size-4 animate-spin" /> ładowanie…</>}
    </p>
  );
}
