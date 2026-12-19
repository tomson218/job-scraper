/**
 * What an account may do: an admin also changes the offers every account shares (fetches them, checks them online,
 * corrects them); a user changes only their own status, star and note of an offer.
 */
export type Role = 'admin' | 'user';

/** A panel account as the API returns it (GET /api/auth/me) – never contains the password. */
export interface User {
	id: number;
	email: string;
	/** ISO 8601 */
	created_at: string;
	role: Role;
}
