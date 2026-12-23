// Rejected, interesting and starred exclude each other – like the triggers of the backend (db_migrate_rejected.py).
import type { Offer } from '@/features/offers/types/offer';

const isRejected = (status: Offer['status']) => status === 'rejected';

/** The offer after a change of its status / star: rejecting takes the star away, starring a rejected offer brings
 * it back to "new"; when one change does both, the rejection wins. */
export function withState<T extends Pick<Offer, 'status' | 'starred'>>(offer: T, patch: Partial<NoInfer<T>>): T {
	const next = { ...offer, ...patch };
	if (isRejected(next.status) && next.starred) {
		return patch.status === undefined ? { ...next, status: 'new' } : { ...next, starred: 0 };
	}
	return next;
}
