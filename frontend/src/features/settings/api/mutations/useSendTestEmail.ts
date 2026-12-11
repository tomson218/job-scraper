// POST /api/notify/test – sends a test email with the SAVED notification settings.
import { useMutation } from '@tanstack/react-query';
import type { TestEmailResult } from '@/features/settings/types/notify';
import { http } from '@/shared/lib/http/client';

export async function sendTestEmail(): Promise<TestEmailResult> {
	const response = await http.post<TestEmailResult>('/notify/test');
	return response.data;
}

export const useSendTestEmail = () => useMutation({ mutationFn: sendTestEmail });
