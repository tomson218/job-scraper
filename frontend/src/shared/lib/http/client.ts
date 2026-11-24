// Axios instance used across the app – the API address comes only from config/env.ts.
import { API_BASE_URL } from '@/shared/config/env';
import { createHttpClient } from '@/shared/lib/http/createHttpClient';

export const http = createHttpClient({ baseURL: API_BASE_URL });
