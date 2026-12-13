/** A panel account as the API returns it (GET /api/auth/me) – never contains the password. */
export interface User {
	id: number;
	email: string;
	/** ISO 8601 */
	created_at: string;
}
