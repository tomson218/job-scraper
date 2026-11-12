// POST /api/cv/extract – umiejętności rozpoznane w wklejonej treści CV.
import { useMutation } from "@tanstack/react-query";
import type { CvProfile } from "@/features/cv/types";
import { http } from "@/shared/lib/http";

export function extractCvSkills(text: string): Promise<Pick<CvProfile, "skills">> {
  return http.post<Pick<CvProfile, "skills">>("/cv/extract", { text }).then((r) => r.data);
}

export const useExtractCvSkills = () => useMutation({ mutationFn: extractCvSkills });
