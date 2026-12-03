// POST /api/notify/test – sends a test email with the SAVED notification settings.
import { useMutation } from '@tanstack/react-query';
import type { TestEmailResult } from '@/features/settings/types/notify';
import { http } from '@/shared/lib/http/client';

export function sendTestEmail(): Promise<TestEmailResult> {
	return http.post<TestEmailResult>('/notify/test').then(r => r.data);
}

export const useSendTestEmail = () => useMutation({ mutationFn: sendTestEmail });
