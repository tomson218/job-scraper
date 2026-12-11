import { describe, expect, it, vi } from 'vitest';
import { openOffers, type OpenTab } from '@/features/offers/lib/openOffers';
import { makeOffer } from '@/test/fixtures';

describe('openOffers', () => {
	it('opens the job board page of every offer', () => {
		const open = vi.fn<OpenTab>(() => window);
		const offers = [makeOffer({ url: 'https://a/1' }), makeOffer({ url: 'https://b/2' })];

		openOffers(offers, open);

		const result = open.mock.calls.map(([url]) => url);
		const expected = ['https://a/1', 'https://b/2'];
		expect(result).toEqual(expected);
	});

	it('returns the offers stopped by the pop-up blocker', () => {
		const open = vi.fn<OpenTab>().mockReturnValueOnce(window).mockReturnValue(null);
		const offers = [makeOffer({ uid: 'a' }), makeOffer({ uid: 'b' }), makeOffer({ uid: 'c' })];

		const result = openOffers(offers, open);
		const expected = { opened: 1, blocked: [offers[1], offers[2]] };

		expect(result).toEqual(expected);
	});

	it('opens nothing for an empty selection', () => {
		const result = openOffers([], () => window);
		const expected = { opened: 0, blocked: [] };

		expect(result).toEqual(expected);
	});
});
