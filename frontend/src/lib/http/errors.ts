import type { AxiosError } from "axios";

/** Błąd API z czytelnym komunikatem (pole `error` z odpowiedzi backendu albo opis problemu z siecią). */
export class ApiError extends Error {
  constructor(message: string, public status?: number, public cause?: unknown) {
    super(message);
    this.name = "ApiError";
  }
}

export function toApiError(err: AxiosError<{ error?: string }>): ApiError {
  if (!err.response) {
    const msg = err.code === "ECONNABORTED"
      ? "Serwer nie odpowiedział na czas"
      : "Brak połączenia z serwerem – czy start.bat jest uruchomiony?";
    return new ApiError(msg, undefined, err);
  }
  const { status, statusText, data } = err.response;
  return new ApiError(data?.error || `${status} ${statusText}`.trim(), status, err);
}
