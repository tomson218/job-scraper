import type { AxiosError } from 'axios';
import type { ApiErrorBody, HttpStatus } from '@/shared/lib/http/types';
import { t } from '@/shared/translations/translate';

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
				? t('The server did not answer in time')
				: t('No connection to the server – is the app running (docker compose up -d)?');
		return new ApiError(msg, undefined, err);
	}
	const { status, statusText, data } = err.response;
	return new ApiError(data?.error || `${status} ${statusText}`.trim(), status, err);
}
