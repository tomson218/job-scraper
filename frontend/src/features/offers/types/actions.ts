// User actions on offers (buttons on an offer and the action bar for the selected ones).
import type { Offer } from '@/features/offers/types/offer';
import type { FollowupAction } from '@/features/offers/types/requests';
import type { Section } from '@/features/sections/types/section';

/** A button on a single offer. */
export type OfferAction =
	| Offer['status']
	| 'star'
	| 'note'
	| 'text'
	| 'history'
	| 'interview_date'
	| 'company_link'
	/** admins only: correct the shared fields of the offer */
	| 'edit_offer'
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
	/** put the selected offers into one of the user's sections */
	| { type: 'section'; sectionId: Section['id'] }
	/** make a new section for the selected offers */
	| { type: 'new_section' }
	/** take the selected offers out of the section being shown */
	| { type: 'unsection'; sectionId: Section['id'] }
	| { type: 'clear' };
