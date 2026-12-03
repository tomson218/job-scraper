/// <reference types="vite/client" />

// Types of the frontend/.env variables (only VITE_-prefixed ones reach the browser).
interface ImportMetaEnv {
	readonly VITE_API_BASE_URL: string;
}

interface ImportMeta {
	readonly env: ImportMetaEnv;
}
