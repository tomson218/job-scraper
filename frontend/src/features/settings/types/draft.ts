// Lokalna kopia ustawień edytowana w formularzu (konwersje: settings/model/draft.ts).
import type { Config } from "@/features/settings/types/config";
import type { CvProfile } from "@/features/settings/types/cvProfile";

export interface Draft {
  /** frazy jako tekst z textarea (jedna w linii) */
  keywords: string;
  exclude: string;
  pages: number;
  location: string;
  /** „pokazuj okno przeglądarki” = odwrotność headless */
  visible: boolean;
  cv: CvProfile[];
  myVoi: string[];
  aliveAfter: boolean;
  aliveHours: number;
  sources: Config["sources"];
}
