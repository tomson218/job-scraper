// POST /api/google/top-offers – sends the top-offers e-mail now.
import { useMutation } from '@tanstack/react-query';
import type { TopOffersResult } from '@/features/google/types/googleStatus';
import { http } from '@/shared/lib/http/client';

export async function sendTopOffers(): Promise<TopOffersResult> {
	const response = await http.post<TopOffersResult>('/google/top-offers');
	return response.data;
}

export const useSendTopOffers = () => useMutation({ mutationFn: sendTopOffers });
