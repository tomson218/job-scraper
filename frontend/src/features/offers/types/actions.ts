// User actions on offers (buttons on an offer and the action bar for the selected ones).
import type { Offer } from '@/features/offers/types/offer';
import type { FollowupAction } from '@/features/offers/types/requests';

/** A button on a single offer. */
export type OfferAction =
	| Offer['status']
	| 'star'
	| 'note'
	| 'text'
	| 'history'
	| 'interview_date'
	| 'company_link'
	| `followup:${FollowupAction}`;

/** An action from the selected offers bar. */
export type BulkAction =
	| { type: 'move'; status: Offer['status'] }
	| { type: 'star' }
	| { type: 'unstar' }
	| { type: 'alive' }
	/** open the selected offers in new browser tabs */
	| { type: 'open' }
	/** add a line to the notes of the selected offers */
	| { type: 'note' }
	| { type: 'clear' };
