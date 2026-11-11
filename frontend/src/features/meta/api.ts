import { useQuery } from "@tanstack/react-query";
import { http } from "@/shared/lib/http";
import type { Meta } from "@/features/meta/types";

export const metaApi = {
  get: (signal?: AbortSignal) => http.get<Meta>("/meta", { signal }).then((r) => r.data),
};

export const metaKeys = {
  all: ["meta"] as const,
};

export const useMeta = () =>
  useQuery({ queryKey: metaKeys.all, queryFn: ({ signal }) => metaApi.get(signal) });
