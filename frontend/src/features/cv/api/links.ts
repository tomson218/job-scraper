// Linki do pobrania (zwykłe <a download>, nie zapytania XHR).
import type { CvProfile } from "@/features/cv/types";
import { http } from "@/shared/lib/http";

/** GET /api/cv/<profile_id>/file – plik CV profilu. */
export const cvFileUrl = (profileId: CvProfile["id"]) => http.getUri({ url: `/cv/${encodeURIComponent(profileId)}/file` });
