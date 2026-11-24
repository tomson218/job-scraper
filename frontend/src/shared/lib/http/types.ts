import type { AxiosResponse, CreateAxiosDefaults } from 'axios';

/** Options for creating the HTTP client (createHttpClient) – field types taken straight from the axios config. */
export interface HttpClientOptions {
	baseURL: NonNullable<CreateAxiosDefaults['baseURL']>;
	/** ms; 60 s by default – export / CV-fit filter can take a while to compute */
	timeout?: CreateAxiosDefaults['timeout'];
}

/** Backend error response body: {"error": "<message>"} (see api/openapi.yaml, Error schema). */
export interface ApiErrorBody {
	error?: string;
}

/** HTTP status code (absent when the server did not respond at all). */
export type HttpStatus = AxiosResponse['status'];
