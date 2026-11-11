// Instancja axiosa używana w całej aplikacji – adres API pochodzi wyłącznie z config/env.ts.
import { API_BASE_URL } from "@/config/env";
import { createHttpClient } from "./createHttpClient";

export const http = createHttpClient({ baseURL: API_BASE_URL });

export { ApiError } from "./errors";
export { createHttpClient, type HttpClientOptions } from "./createHttpClient";
