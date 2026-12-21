// GET /api/google/status, POST /api/google/connect, POST /api/google/top-offers.

export interface GoogleStatus {
	/** data/google_client_secret.json holds an OAuth client */
	configured: boolean;
	connected: boolean;
	/** the connected Gmail address ('' when not connected) */
	email: string;
	connected_at: GoogleStatus['email'];
	/** the address to register in the OAuth client (Authorized redirect URIs) */
	redirect_uri: GoogleStatus['email'];
}

export interface ConnectGoogleResult {
	/** Google's consent page */
	url: string;
}

export interface TopOffersResult {
	sent: boolean;
	offers: number;
	to: GoogleStatus['email'];
}
