// POST /api/cv/extract – umiejętności rozpoznane w wklejonej treści CV.
import { useMutation } from "@tanstack/react-query";
import type { CvExtractRequest, CvExtractResult } from "@/features/cv/types";
import { http } from "@/shared/lib/http";

export function extractCvSkills(text: CvExtractRequest["text"]): Promise<CvExtractResult> {
  return http.post<CvExtractResult>("/cv/extract", { text } satisfies CvExtractRequest).then((r) => r.data);
}

export const useExtractCvSkills = () => useMutation({ mutationFn: extractCvSkills });
