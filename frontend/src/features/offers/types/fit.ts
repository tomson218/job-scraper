// Dopasowanie oferty do profili CV (liczone przez backend).
import type { CvProfile } from "@/features/cv/types/cvProfile";

/** Wynik dopasowania oferty do jednego profilu CV (gdy podano parametr cv). */
export interface Fit {
  /** 0–100 */
  score: number;
  profile: CvProfile["id"];
  profile_name: CvProfile["name"];
  /** technologie z oferty, które są w profilu */
  matched: CvProfile["skills"];
  /** technologie z oferty, których w profilu brakuje */
  missing: CvProfile["skills"];
  level?: string | null;
  req_years?: number | null;
}

/** Jak bardzo dany profil CV pasuje do oferty (lista od najlepszego – do wyboru CV przy aplikowaniu). */
export interface CvMatch extends Pick<Fit, "profile" | "profile_name" | "score"> {
  /** czy do profilu jest wgrany plik CV (można go pobrać i wysłać) */
  has_file: boolean;
}
