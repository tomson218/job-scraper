// The only place that reads the frontend environment variables (frontend/.env, .env.local).
// The rest of the app imports constants from here, never from import.meta.env directly.

function required(name: keyof ImportMetaEnv, value: string | undefined): string {
	if (!value?.trim()) throw new Error(`Missing variable ${name} – fill in frontend/.env`);
	return value.trim();
}

/** Base API URL, e.g. "/api" or "http://127.0.0.1:5055/api" (no trailing "/"). */
export const API_BASE_URL = required('VITE_API_BASE_URL', import.meta.env.VITE_API_BASE_URL).replace(/\/+$/, '');
