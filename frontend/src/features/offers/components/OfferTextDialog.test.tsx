import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import { renderRoute, waitForOffers } from '@/test/render';
import { chooseMoreAction, openMoreActions } from '@/test/offerList';
import { db } from '@/test/mockDb';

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
		const betaMenu = await openMoreActions(user, offerItem('Beta'));
		const betaHasButton = within(betaMenu).queryByRole('menuitem', { name: /Offer text/ }) !== null;
		await user.keyboard('{Escape}');

		await chooseMoreAction(user, /Offer text/, offerItem('Alfa'));
		const dialog = await screen.findByRole('dialog');

		const result = {
			betaHasButton,
			text: (await within(dialog).findByText('Wymagamy: SQL, Python')).textContent,
		};
		const expected = { betaHasButton: false, text: 'Wymagamy: SQL, Python' };

		expect(result).toEqual(expected);
	});
});
