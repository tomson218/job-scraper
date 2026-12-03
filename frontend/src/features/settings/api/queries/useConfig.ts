// GET /api/config – settings (with info about uploaded CV files on the profiles).
import { queryOptions, useQuery } from '@tanstack/react-query';
import { configKeys } from '@/features/settings/api/keys';
import type { Config } from '@/features/settings/types/config';
import { http } from '@/shared/lib/http/client';

export function fetchConfig(signal?: AbortSignal): Promise<Config> {
	return http.get<Config>('/config', { signal }).then(r => r.data);
}

/** staleTime 0: the form always starts from the current state of config.json. */
export const configQueryOptions = () =>
	queryOptions({ queryKey: configKeys.all, queryFn: ({ signal }) => fetchConfig(signal), staleTime: 0 });

export const useConfig = () => useQuery(configQueryOptions());
