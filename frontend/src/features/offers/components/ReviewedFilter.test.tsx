import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import { renderRoute, waitForOffers } from '@/test/render';
import { db } from '@/test/mockDb';

const shownCompanies = () =>
	screen
		.getAllByRole('listitem')
		.filter(li => li.dataset.uid)
		.map(li => li.querySelector('h3 + p span')?.textContent);

describe('ReviewedFilter – offers with "Reviewed" in the note', () => {
	it.each([
		['Note: reviewed', ['Alfa']],
		['Note: not reviewed', ['Beta', 'Gamma']],
	])('"%s" -> %o', async (option, expected) => {
		db.offers = [
			makeOffer({ company: 'Alfa', note: 'CV wysłane\nPrzejrzane' }),
			makeOffer({ company: 'Beta', note: 'do sprawdzenia' }),
			makeOffer({ company: 'Gamma', note: '' }),
		];
		const { user } = renderRoute('/offers/active');
		await waitForOffers('Alfa');

		await user.click(screen.getByRole('combobox', { name: 'Note "Reviewed"' }));
		await user.click(await screen.findByRole('option', { name: option }));
		await waitFor(() => expect(shownCompanies()).toEqual(expected));

		const result = shownCompanies();

		expect(result).toEqual(expected);
	});
});
