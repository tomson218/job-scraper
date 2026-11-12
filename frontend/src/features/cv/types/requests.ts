// Zapytania i odpowiedzi API plików CV.
import type { CvFileInfo, CvProfile } from "@/features/cv/types/cvProfile";

/** Argumenty wgrania pliku (POST /api/cv/<profile_id>/file, multipart). */
export interface UploadCvFileVars {
  profileId: CvProfile["id"];
  file: File;
}

/** Body POST /api/cv/extract – wklejona treść CV. */
export interface CvExtractRequest {
  text: string;
}

/** Odpowiedź POST /api/cv/extract. */
export type CvExtractResult = Pick<CvProfile, "skills">;

/** Odpowiedź DELETE /api/cv/<profile_id>/file – `deleted` = false, gdy pliku nie było. */
export interface DeleteCvFileResult {
  deleted: boolean;
}

/** Rozmiar pliku w bajtach (do formatowania „KB / MB”). */
export type CvFileSize = CvFileInfo["size"];
