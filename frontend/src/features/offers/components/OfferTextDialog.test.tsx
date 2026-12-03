import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import { renderRoute, waitForOffers } from '@/test/render';
import { db } from '@/test/server';

const offerItem = (company: string) => screen.getByText(company).closest('li[data-uid]') as HTMLElement;

describe('OfferTextDialog – the saved offer text', () => {
	it('the button appears only on offers with saved text and opens the text', async () => {
		db.offers = [
			makeOffer({ uid: 'saved', company: 'Alfa', status: 'applied', has_text: true }),
			makeOffer({ uid: 'plain', company: 'Beta', status: 'applied', has_text: false }),
		];
		db.offerTexts.saved = { text: 'Wymagamy: SQL, Python', saved_at: '2026-11-20T10:00:00+00:00' };
		const { user } = renderRoute('/offers/applied');
		await waitForOffers('Alfa');
		const betaHasButton = within(offerItem('Beta')).queryByRole('button', { name: /Treść oferty/ }) !== null;

		await user.click(within(offerItem('Alfa')).getByRole('button', { name: /Treść oferty/ }));
		const dialog = await screen.findByRole('dialog');

		const result = {
			betaHasButton,
			text: (await within(dialog).findByText('Wymagamy: SQL, Python')).textContent,
		};
		const expected = { betaHasButton: false, text: 'Wymagamy: SQL, Python' };

		expect(result).toEqual(expected);
	});
});
