// GET /api/config – ustawienia (z informacją o wgranych plikach CV przy profilach).
import { queryOptions, useQuery } from "@tanstack/react-query";
import { configKeys } from "@/features/settings/api/keys";
import type { Config } from "@/features/settings/types";
import { http } from "@/shared/lib/http";

export function fetchConfig(signal?: AbortSignal): Promise<Config> {
  return http.get<Config>("/config", { signal }).then((r) => r.data);
}

/** staleTime 0: formularz zawsze startuje od aktualnego stanu pliku config.json. */
export const configQueryOptions = () =>
  queryOptions({ queryKey: configKeys.all, queryFn: ({ signal }) => fetchConfig(signal), staleTime: 0 });

export const useConfig = () => useQuery(configQueryOptions());
