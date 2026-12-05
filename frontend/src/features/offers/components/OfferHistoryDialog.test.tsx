import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeMeta, makeOffer } from '@/test/fixtures';
import { renderRoute, waitForOffers } from '@/test/render';
import { db } from '@/test/server';

const offerItem = (company: string) => screen.getByText(company).closest('li[data-uid]') as HTMLElement;
const textOf = (element: HTMLElement) => element.querySelector('span')?.textContent;

describe('OfferHistoryDialog – the application timeline', () => {
	it('the button appears only on offers with a history and lists the events with the CV', async () => {
		const cv = makeMeta().cv_profiles[0];
		db.offers = [
			makeOffer({ uid: 'a', company: 'Alfa', status: 'applied', status_changed: '2026-11-20T10:00:00+00:00' }),
			makeOffer({ uid: 'b', company: 'Beta', status: 'applied' }),
		];
		db.offerHistory.a = [
			{ event: 'applied', cv: cv.id, at: '2026-11-20T10:00:00+00:00' },
			{ event: 'replied', cv: null, at: '2026-11-27T09:00:00+00:00' },
		];
		const { user } = renderRoute('/offers/applied');
		await waitForOffers('Alfa');
		const betaHasButton = within(offerItem('Beta')).queryByRole('button', { name: 'History' }) !== null;

		await user.click(within(offerItem('Alfa')).getByRole('button', { name: 'History' }));
		const dialog = await screen.findByRole('dialog');
		await within(dialog).findByText('The company replied');

		const rows = within(dialog).getAllByRole('listitem');
		const result = {
			betaHasButton,
			events: rows.map(textOf),
			hasCvName: within(rows[0]).queryByText(`CV: ${cv.name}`) !== null,
		};
		const expected = { betaHasButton: false, events: ['Applied', 'The company replied'], hasCvName: true };

		expect(result).toEqual(expected);
	});
});
