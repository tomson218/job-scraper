// After applying: check the offer page right away, so its text is saved before the offer expires
// (the backend keeps the text of applied / interview offers – GET /api/offers/<uid>/text).
import { useCallback } from 'react';
import { useStartAlive } from '@/features/jobs/api/mutations/useStartAlive';
import type { Offer } from '@/features/offers/types/offer';

const KEEP_TEXT_STATUSES: Offer['status'][] = ['applied', 'interview'];

export const isTextKept = (status: Offer['status'] | undefined) => !!status && KEEP_TEXT_STATUSES.includes(status);

/**
 * Returns `keepText(uids, status)` – starts a quiet liveness check of these offers when the status keeps the text.
 * When another job is running the backend saves the text on its next check anyway.
 */
export function useKeepOfferText() {
	const mutate = useStartAlive().mutate;
	return useCallback(
		(uids: Offer['uid'][], status: Offer['status'] | undefined) => {
			if (isTextKept(status)) mutate(uids);
		},
		[mutate],
	);
}
