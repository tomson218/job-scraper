// Lokalna kopia ustawień edytowana na stronie Ustawienia (konwersje: settings/model/draft.ts).
// Profile CV edytuje osobny widok (/cv), więc ich tu nie ma.
import type { AliveCheckConfig, Config } from "@/features/settings/types/config";

export interface Draft {
  /** frazy jako tekst z textarea (jedna w linii) */
  keywords: string;
  exclude: string;
  pages: Config["max_pages"];
  location: Config["location"];
  /** „pokazuj okno przeglądarki” = odwrotność headless */
  visible: Config["headless"];
  myVoi: Config["my_voivodeships"];
  aliveAfter: NonNullable<AliveCheckConfig["after_scrape"]>;
  aliveHours: NonNullable<AliveCheckConfig["hours"]>;
  sources: Config["sources"];
}
