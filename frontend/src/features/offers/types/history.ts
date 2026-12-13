// The application timeline of an offer (GET /api/offers/<uid>/history).
import type { Offer } from '@/features/offers/types/offer';
import type { OfferStatus } from '@/features/offers/types/status';

export interface OfferEvent {
	/** a status the offer got, or a follow-up that did not change it */
	event: OfferStatus | 'reminded' | 'replied';
	/** id of the CV profile sent (only for "applied") */
	cv: Offer['applied_cv'];
	at: string;
}

export interface OfferHistory {
	/** oldest first */
	events: OfferEvent[];
}
