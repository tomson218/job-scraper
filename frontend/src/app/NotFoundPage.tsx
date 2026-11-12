import { Link } from "react-router";
import { buttonVariants } from "@/shared/components/ui/button";

/** Widok dla nieznanego adresu (React Router, ścieżka "*"). */
export function NotFoundPage() {
  return (
    <main className="mx-auto grid max-w-6xl place-items-center gap-3 px-4 py-24 text-center sm:px-7">
      <h2 className="text-lg font-semibold">Nie ma takiej strony</h2>
      <p className="text-muted-foreground">Adres jest niepoprawny albo strona została przeniesiona.</p>
      <Link to="/offers/active" className={buttonVariants()}>Przejdź do ofert</Link>
    </main>
  );
}
