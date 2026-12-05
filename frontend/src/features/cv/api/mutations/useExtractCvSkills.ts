// POST /api/cv/extract – skills recognised in pasted CV text.
import { useMutation } from '@tanstack/react-query';
import type { CvExtractRequest, CvExtractResult } from '@/features/cv/types/requests';
import { http } from '@/shared/lib/http/client';

export async function extractCvSkills(text: CvExtractRequest['text']): Promise<CvExtractResult> {
	const response = await http.post<CvExtractResult>('/cv/extract', { text } satisfies CvExtractRequest);
	return response.data;
}

export const useExtractCvSkills = () => useMutation({ mutationFn: extractCvSkills });
