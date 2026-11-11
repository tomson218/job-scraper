/// <reference types="vite/client" />

// Typy zmiennych z frontend/.env (tylko z prefiksem VITE_ trafiają do przeglądarki).
interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
