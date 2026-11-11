import axios, { isAxiosError, isCancel, type AxiosInstance } from "axios";
import { toApiError } from "@/shared/lib/http/errors";
import type { HttpClientOptions } from "@/shared/lib/http/types";

/** Tworzy skonfigurowaną instancję axiosa: baseURL, timeout, parametry "a,b,c", błędy -> ApiError. */
export function createHttpClient({ baseURL, timeout = 60_000 }: HttpClientOptions): AxiosInstance {
  const client = axios.create({
    baseURL,
    timeout, // eksport / filtr po dopasowaniu CV potrafią chwilę policzyć
    headers: { Accept: "application/json" },
    // tablice w parametrach jako "a,b,c" – tak oczekuje backend (sources, contracts, voi)
    paramsSerializer: { serialize: serializeParams },
  });

  client.interceptors.response.use(
    (res) => res,
    (err: unknown) => {
      if (isCancel(err)) return Promise.reject(err); // anulowane przez TanStack Query – bez zamiany
      return Promise.reject(isAxiosError(err) ? toApiError(err) : err);
    },
  );

  return client;
}

function serializeParams(params: Record<string, unknown> | URLSearchParams): string {
  if (params instanceof URLSearchParams) return params.toString();
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    p.set(k, Array.isArray(v) ? v.join(",") : String(v));
  }
  return p.toString();
}
