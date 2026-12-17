// The CV match shown on an offer card: the chosen CV (filter "CV: …") or, without one, the best of all profiles –
// so hovering any offer shows what you have and which skills are missing.
import type { Fit } from '@/features/offers/types/fit';
import type { Offer } from '@/features/offers/types/offer';

/** The best profile from `cv_ranking` as a Fit (with the offer's level and years), or null without profiles. */
export function bestRankedFit(o: Offer): Fit | null {
	const best = o.cv_ranking?.[0];
	if (!best) return null;
	return {
		score: best.score,
		profile: best.profile,
		profile_name: best.profile_name,
		matched: best.matched,
		missing: best.missing,
		level: o.level ?? null,
		req_years: o.req_years ?? null,
	};
}

/** The fit for the chosen CV, else the best ranked one. */
export const shownFit = (o: Offer): Fit | null => o.fit ?? bestRankedFit(o);
