// Instancja axiosa używana w całej aplikacji – adres API pochodzi wyłącznie z config/env.ts.
import { API_BASE_URL } from "@/shared/config/env";
import { createHttpClient } from "@/shared/lib/http/createHttpClient";

export const http = createHttpClient({ baseURL: API_BASE_URL });

export { ApiError } from "@/shared/lib/http/errors";
export { createHttpClient } from "@/shared/lib/http/createHttpClient";
export type { ApiErrorBody, HttpClientOptions, HttpStatus } from "@/shared/lib/http/types";
