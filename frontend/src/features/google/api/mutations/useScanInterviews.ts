// POST /api/google/interviews/scan – reads recent interview invitations in Gmail now.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { googleKeys } from '@/features/google/api/keys';
import type { ScanResult } from '@/features/google/types/interviewSuggestion';
import { http } from '@/shared/lib/http/client';

export async function scanInterviews(): Promise<ScanResult> {
	const response = await http.post<ScanResult>('/google/interviews/scan');
	return response.data;
}

export function useScanInterviews() {
	const qc = useQueryClient();
	return useMutation({
		mutationFn: scanInterviews,
		onSuccess: () => qc.invalidateQueries({ queryKey: googleKeys.interviews() }),
	});
}
