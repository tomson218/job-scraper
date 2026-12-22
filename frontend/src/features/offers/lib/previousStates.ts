import type { Offer } from '@/features/offers/types/offer';

/** The status and star an offer had before a bulk change – what "Undo" writes back. */
export type PreviousState = Pick<Offer, 'status' | 'starred'>;

/**
 * The selected offers grouped by their earlier status and star, one group per bulk request. Empty when any selected
 * offer is not on the current page (e.g. "select all matching"), because its earlier state is unknown.
 */
export function previousStates(offers: Offer[], uids: Offer['uid'][]): [PreviousState, Offer['uid'][]][] {
	const byUid = new Map(offers.map(o => [o.uid, o]));
	if (!uids.every(uid => byUid.has(uid))) return [];
	const groups = new Map<string, [PreviousState, Offer['uid'][]]>();
	for (const uid of uids) {
		const { status, starred } = byUid.get(uid)!;
		const key = `${status}:${starred}`;
		const group = groups.get(key) ?? [{ status, starred }, []];
		group[1].push(uid);
		groups.set(key, group);
	}
	return [...groups.values()];
}
