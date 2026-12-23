import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import { db } from '@/test/mockDb';
import { chooseMoreAction, offerItem, renderOffers } from '@/test/offerList';

const employerUrl = 'https://kariera.example.com/1';

describe('offer actions', () => {
	it('an offer that has ended offers nothing to apply to', async () => {
		db.offers = [
			makeOffer({ uid: 'a', company: 'Alfa', company_url: employerUrl }),
			makeOffer({ uid: 'b', company: 'Beta', company_url: employerUrl, alive: 'dead' }),
		];
		await renderOffers('/offers/all');

		const canApply = (company: string) =>
			within(offerItem(company)).queryByRole('link', { name: /Apply at employer/ }) !== null;
		const result = { alfa: canApply('Alfa'), beta: canApply('Beta') };
		const expected = { alfa: true, beta: false };
		expect(result).toEqual(expected);
	});

	it('"Mark applied" in "More actions" marks the offer applied without the Apply flow', async () => {
		db.offers = [makeOffer({ uid: 'a', company: 'Alfa' })];
		const { user } = await renderOffers('/offers/all');

		await chooseMoreAction(user, 'Mark applied', offerItem('Alfa'));
		await waitFor(() => expect(db.offers[0].status).toBe('applied'));

		const result = (await screen.findByText('Marked as applied')).textContent;
		const expected = 'Marked as applied';
		expect(result).toBe(expected);
	});
});
