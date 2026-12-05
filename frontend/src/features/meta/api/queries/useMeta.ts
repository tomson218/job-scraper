// GET /api/meta – filter dictionaries, CV profiles, database stats, recent scrapes.
import { queryOptions, useQuery } from '@tanstack/react-query';
import { metaKeys } from '@/features/meta/api/keys';
import type { Meta } from '@/features/meta/types/meta';
import { http } from '@/shared/lib/http/client';

export async function fetchMeta(signal?: AbortSignal): Promise<Meta> {
	const response = await http.get<Meta>('/meta', { signal });
	return response.data;
}

export const metaQueryOptions = () =>
	queryOptions({ queryKey: metaKeys.all, queryFn: ({ signal }) => fetchMeta(signal) });

export const useMeta = () => useQuery(metaQueryOptions());
