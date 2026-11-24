// Driving distance from home: badge on the offer, distance filter, "nearest first" sorting, settings.
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute, waitForOffers } from '@/test/render';
import { db } from '@/test/server';

const offerItem = (company: string) => screen.getByText(company).closest('li')!;
const shownCompanies = () =>
	screen
		.getAllByRole('listitem')
		.filter(li => li.dataset.uid)
		.map(li => within(li).getByRole('heading').nextElementSibling!.textContent!.split('·')[0].trim());
const findOffer = (uid: string) => db.offers.find(o => o.uid === uid)!;

function setDistances() {
	Object.assign(findOffer('a'), { travel_km: 80.2, travel_min: 62, travel_place: 'Grzegórzki, Kraków' });
	Object.assign(findOffer('b'), { travel_km: 38.6, travel_min: 36, travel_place: 'Kielce' });
}

describe('driving distance', () => {
	it('shows km and travel time with the destination in the tooltip', async () => {
		setDistances();
		renderRoute('/offers/active');
		await waitForOffers();

		const result = within(offerItem('Alfa')).getByText('80 km · 1 h 2 min').closest('[title]');
		const expected = 'Dojazd samochodem z Jędrzejów do: Grzegórzki, Kraków';

		expect(result).toHaveAttribute('title', expected);
	});

	it('distance filter keeps only offers within range and goes to the URL', async () => {
		setDistances();
		const { location } = renderRoute('/offers/active?max_km=40');
		await waitForOffers('Beta');

		const result = { companies: shownCompanies(), url: location() };
		const expected = { companies: ['Beta'], url: '/offers/active?max_km=40' };

		expect(result).toEqual(expected);
	});

	it('"nearest first" sorting puts offers without a route last', async () => {
		setDistances();
		renderRoute('/offers/active?sort=distance');
		await waitForOffers('Beta');

		const result = shownCompanies();
		const expected = ['Beta', 'Alfa', 'Gamma'];

		expect(result).toEqual(expected);
	});

	it('settings: "compute now" starts the travel job', async () => {
		const { user } = renderRoute('/settings');
		await user.click(await screen.findByRole('button', { name: /Policz dojazd teraz/ }));

		await waitFor(() => expect(db.job.phase).toBe('travel'));
		const result = db.job.running;
		const expected = true;

		expect(result).toBe(expected);
	});
});
