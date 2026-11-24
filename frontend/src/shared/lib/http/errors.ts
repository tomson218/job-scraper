import type { AxiosError } from 'axios';
import type { ApiErrorBody, HttpStatus } from '@/shared/lib/http/types';

/** API error with a readable message (the `error` field of the backend response or a network problem description). */
export class ApiError extends Error {
	constructor(
		message: NonNullable<ApiErrorBody['error']>,
		public status?: HttpStatus,
		public cause?: unknown,
	) {
		super(message);
		this.name = 'ApiError';
	}
}

export function toApiError(err: AxiosError<ApiErrorBody>): ApiError {
	if (!err.response) {
		const msg =
			err.code === 'ECONNABORTED'
				? 'Serwer nie odpowiedział na czas'
				: 'Brak połączenia z serwerem – czy start.bat jest uruchomiony?';
		return new ApiError(msg, undefined, err);
	}
	const { status, statusText, data } = err.response;
	return new ApiError(data?.error || `${status} ${statusText}`.trim(), status, err);
}
