// GET /api/market/salaries – typical pay per job title group and region.
import { queryOptions, useQuery } from '@tanstack/react-query';
import { marketKeys } from '@/features/market/api/keys';
import type { Salaries } from '@/features/market/types/salaries';
import { http } from '@/shared/lib/http/client';

export async function fetchSalaries(signal?: AbortSignal): Promise<Salaries> {
	const response = await http.get<Salaries>('/market/salaries', { signal });
	return response.data;
}

export const salariesQueryOptions = () =>
	queryOptions({
		queryKey: marketKeys.salaries(),
		queryFn: ({ signal }) => fetchSalaries(signal),
		// offers and job title groups change elsewhere – refetch when the page opens
		staleTime: 0,
	});

export const useSalaries = () => useQuery(salariesQueryOptions());
