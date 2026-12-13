import { describe, expect, it } from 'vitest';
import { formatTravel, yearsText } from '@/features/offers/lib/offerTexts';
import { makeOffer } from '@/test/fixtures';

describe('offer texts', () => {
	it('formats the distance and the driving time', () => {
		const result = formatTravel(makeOffer({ travel_km: 80.2, travel_min: 62 }));
		const expected = '80 km · 1 h 2 min';

		expect(result).toBe(expected);
	});

	it.each([
		[1, 'requires 1 year of experience'],
		[3, 'requires 3 years of experience'],
	])('%i -> "%s"', (years, expected) => {
		const result = yearsText(makeOffer({ req_years: years }));

		expect(result).toBe(expected);
	});
});
