// Jedyne miejsce, które czyta zmienne środowiskowe frontendu (frontend/.env, .env.local).
// Reszta aplikacji importuje stałe stąd, nigdy z import.meta.env bezpośrednio.

function required(name: keyof ImportMetaEnv, value: string | undefined): string {
  if (!value?.trim()) throw new Error(`Brak zmiennej ${name} – uzupełnij frontend/.env`);
  return value.trim();
}

/** Bazowy adres API, np. "/api" albo "http://127.0.0.1:5055/api" (bez końcowego "/"). */
export const API_BASE_URL = required("VITE_API_BASE_URL", import.meta.env.VITE_API_BASE_URL).replace(/\/+$/, "");
