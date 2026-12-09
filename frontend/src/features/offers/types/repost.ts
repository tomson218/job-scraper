// An earlier ad of the same job (title, company, place) under another link.
export interface Repost {
	/** what you did with the earlier ad; "reposted" = nothing, but it was gone before this one appeared */
	kind: 'applied' | 'rejected' | 'hidden' | 'reposted';
	source: string;
	url: string;
	first_seen: string;
}
