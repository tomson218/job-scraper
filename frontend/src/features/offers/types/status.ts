/** Offer status stored in the database (interview = invited to an interview). */
export type OfferStatus = 'new' | 'interesting' | 'applied' | 'interview' | 'rejected' | 'hidden';

/** List tabs: statuses + composite views (new since the last review, active, remote, starred, all). */
export type Tab =
	'fresh' | 'active' | 'remote' | 'starred' | 'interesting' | 'applied' | 'interview' | 'rejected' | 'hidden' | 'all';
