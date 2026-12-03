/** A named set of filters of the offer list. */
export interface SavedView {
	name: string;
	/** panel address with the filters, e.g. "/offers/remote?q=sql" */
	path: string;
}
