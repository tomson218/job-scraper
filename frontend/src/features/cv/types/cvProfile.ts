// Profile CV i wgrane pliki CV (PDF / DOCX / TXT) – pliki trzymane lokalnie w data/cv/<id profilu>/.
import type { Offer } from "@/features/offers/types/offer";

export interface CvFileInfo {
  name: string;
  size: number;
  /** ISO 8601 */
  uploaded: string;
}

export interface CvProfile {
  id: string;
  name: string;
  /** stanowiska – dopasowanie po tytule oferty */
  roles: string[];
  skills: string[];
  years: number;
  /** poziom kandydata – ta sama skala co poziom oferty */
  level: NonNullable<Offer["level"]>;
  /** tylko do odczytu – backend dopisuje informację o wgranym pliku */
  file?: CvFileInfo | null;
}

/** Odpowiedź po wgraniu pliku: info + umiejętności rozpoznane w treści. */
export interface CvUploadResult {
  file: CvFileInfo;
  skills: CvProfile["skills"];
  text_chars: number;
}
