import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import { bestRankedFit, shownFit } from '@/features/offers/lib/shownFit';
import type { CvMatch, Fit } from '@/features/offers/types/fit';

const ranking: CvMatch[] = [
	{ profile: 'cv1', profile_name: 'Data', score: 82, matched: ['SQL'], missing: ['Power BI'], has_file: true },
	{ profile: 'cv2', profile_name: 'Web', score: 31, matched: [], missing: ['SQL'], has_file: false },
];
const chosen: Fit = { score: 40, profile: 'cv2', profile_name: 'Web', matched: [], missing: ['SQL'] };

describe('shownFit – the CV match on every offer card', () => {
	it('without a chosen CV the best ranked profile is shown, with the offer level and years', () => {
		const offer = makeOffer({ fit: null, cv_ranking: ranking, level: 'mid', req_years: 2 });

		const result = shownFit(offer);
		const expected: Fit = {
			score: 82,
			profile: 'cv1',
			profile_name: 'Data',
			matched: ['SQL'],
			missing: ['Power BI'],
			level: 'mid',
			req_years: 2,
		};

		expect(result).toEqual(expected);
	});

	it('the chosen CV wins over the ranking', () => {
		const result = shownFit(makeOffer({ fit: chosen, cv_ranking: ranking }));
		const expected = chosen;

		expect(result).toBe(expected);
	});

	it('no profiles -> nothing to show', () => {
		const result = bestRankedFit(makeOffer({ fit: null, cv_ranking: [] }));
		const expected = null;

		expect(result).toBe(expected);
	});
});
