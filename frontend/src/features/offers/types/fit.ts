/** Wynik dopasowania oferty do profilu CV (liczony przez backend, gdy podano parametr cv). */
export interface Fit {
  score: number;
  profile_name: string;
  matched: string[];
  missing: string[];
  level?: string | null;
  req_years?: number | null;
}

/** Jak bardzo dany profil CV pasuje do oferty (lista od najlepszego – do wyboru CV przy aplikowaniu). */
export interface CvMatch {
  profile: string;
  profile_name: string;
  score: number;
  /** czy do profilu jest wgrany plik CV (można go pobrać i wysłać) */
  has_file: boolean;
}
