import type { AxiosResponse, CreateAxiosDefaults } from "axios";

/** Opcje tworzenia klienta HTTP (createHttpClient) – typy pól wprost z konfiguracji axiosa. */
export interface HttpClientOptions {
  baseURL: NonNullable<CreateAxiosDefaults["baseURL"]>;
  /** ms; domyślnie 60 s – eksport / filtr po dopasowaniu CV potrafią chwilę policzyć */
  timeout?: CreateAxiosDefaults["timeout"];
}

/** Treść odpowiedzi błędu z backendu: {"error": "<komunikat>"} (patrz api/openapi.yaml, schemat Error). */
export interface ApiErrorBody {
  error?: string;
}

/** Kod HTTP odpowiedzi (brak, gdy serwer w ogóle nie odpowiedział). */
export type HttpStatus = AxiosResponse["status"];
