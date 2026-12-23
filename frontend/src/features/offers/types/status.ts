/**
 * Offer status (interview = invited to an interview). `expired` is never set by hand: the online check found the offer
 * gone from its job board and the account had it as new / interesting.
 */
export type OfferStatus = 'new' | 'interesting' | 'applied' | 'interview' | 'rejected' | 'hidden' | 'expired';

/** List tabs: statuses + composite views (new since the last review, active, remote, starred, all). */
export type Tab =
	| 'fresh'
	| 'active'
	| 'remote'
	| 'starred'
	| 'interesting'
	| 'applied'
	| 'interview'
	| 'rejected'
	| 'hidden'
	| 'expired'
	| 'all';
