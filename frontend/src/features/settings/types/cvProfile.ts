// Profile CV i wgrane pliki CV (PDF / DOCX / TXT) – pliki trzymane lokalnie w data/cv/<id profilu>/.
import type { Level } from "@/features/offers/types/offer";

export interface CvFileInfo {
  name: string;
  size: number;
  uploaded: string;
}

export interface CvProfile {
  id: string;
  name: string;
  roles: string[];
  skills: string[];
  years: number;
  level: Level;
  /** tylko do odczytu – backend dopisuje informację o wgranym pliku */
  file?: CvFileInfo | null;
}

/** Odpowiedź po wgraniu pliku: info + umiejętności rozpoznane w treści. */
export interface CvUploadResult {
  file: CvFileInfo;
  skills: string[];
  text_chars: number;
}
