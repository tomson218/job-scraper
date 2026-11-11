/** Opcje tworzenia klienta HTTP (createHttpClient). */
export interface HttpClientOptions {
  baseURL: string;
  /** ms; domyślnie 60 s – eksport / filtr po dopasowaniu CV potrafią chwilę policzyć */
  timeout?: number;
}
