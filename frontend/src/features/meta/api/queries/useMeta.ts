// GET /api/meta – filter dictionaries, CV profiles, database stats, recent scrapes.
import { queryOptions, useQuery } from '@tanstack/react-query';
import { metaKeys } from '@/features/meta/api/keys';
import type { Meta } from '@/features/meta/types/meta';
import { http } from '@/shared/lib/http/client';

export function fetchMeta(signal?: AbortSignal): Promise<Meta> {
	return http.get<Meta>('/meta', { signal }).then(r => r.data);
}

export const metaQueryOptions = () =>
	queryOptions({ queryKey: metaKeys.all, queryFn: ({ signal }) => fetchMeta(signal) });

export const useMeta = () => useQuery(metaQueryOptions());
