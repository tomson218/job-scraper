// GET /api/offers/<uid>/text – the saved offer page text (kept for applied offers; offers expire).
export interface OfferText {
	text: string;
	/** when the text was saved (ISO 8601) */
	saved_at: string;
}
