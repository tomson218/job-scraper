import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import { renderRoute, waitForOffers } from '@/test/render';
import { db } from '@/test/server';

const offerItem = (company: string) => screen.getByText(company).closest('li[data-uid]') as HTMLElement;
const pick = (company: string) => within(offerItem(company)).getByRole('checkbox', { name: 'Select offer' });
const bar = () => screen.getByRole('toolbar', { name: 'Actions on selected' });

afterEach(() => vi.restoreAllMocks());

describe('useOpenSelected – "Open" in the selected offers bar', () => {
	it('opens the selected offers in new tabs', async () => {
		const open = vi.spyOn(window, 'open').mockReturnValue(window);
		db.offers = [
			makeOffer({ company: 'Alfa', url: 'https://a/1' }),
			makeOffer({ company: 'Beta', url: 'https://b/2' }),
			makeOffer({ company: 'Gamma', url: 'https://c/3' }),
		];
		const { user } = renderRoute('/offers/active');
		await waitForOffers('Alfa');

		await user.click(pick('Alfa'));
		await user.click(pick('Gamma'));
		await user.click(within(bar()).getByRole('button', { name: /Open/ }));

		const result = {
			urls: open.mock.calls.map(([url]) => url),
			toast: (await screen.findByText(/Opened/)).textContent,
		};
		const expected = { urls: ['https://a/1', 'https://c/3'], toast: 'Opened 2 offers' };

		expect(result).toEqual(expected);
	});

	it('explains how to allow pop-ups when the browser blocks the tabs', async () => {
		vi.spyOn(window, 'open').mockReturnValueOnce(window).mockReturnValue(null);
		db.offers = [makeOffer({ company: 'Alfa' }), makeOffer({ company: 'Beta' })];
		const { user } = renderRoute('/offers/active');
		await waitForOffers('Alfa');

		await user.click(pick('Alfa'));
		await user.click(pick('Beta'));
		await user.click(within(bar()).getByRole('button', { name: /Open/ }));

		const result = (await screen.findByText(/The browser blocked/)).textContent;
		const expected = 'The browser blocked 1 tab';

		expect(result).toBe(expected);
	});

	it('opens the blocked offers one per click with "Open next"', async () => {
		const open = vi
			.spyOn(window, 'open')
			.mockReturnValueOnce(window)
			.mockReturnValueOnce(null)
			.mockReturnValueOnce(null);
		db.offers = [
			makeOffer({ company: 'Alfa', url: 'https://a/1' }),
			makeOffer({ company: 'Beta', url: 'https://b/2' }),
			makeOffer({ company: 'Gamma', url: 'https://c/3' }),
		];
		const { user } = renderRoute('/offers/active');
		await waitForOffers('Alfa');
		await user.click(pick('Alfa'));
		await user.click(pick('Beta'));
		await user.click(pick('Gamma'));
		await user.click(within(bar()).getByRole('button', { name: /Open/ }));
		open.mockReturnValue(window); // the next clicks are new gestures – the browser lets one tab through

		await user.click(await screen.findByRole('button', { name: 'Open next (2 left)' }));
		await user.click(await screen.findByRole('button', { name: 'Open next (1 left)' }));

		const result = {
			urls: open.mock.calls.slice(3).map(([url]) => url),
			toast: (await screen.findByText('All selected offers opened')).textContent,
		};
		const expected = { urls: ['https://b/2', 'https://c/3'], toast: 'All selected offers opened' };

		expect(result).toEqual(expected);
	});

	it('asks before opening many tabs and opens nothing when cancelled', async () => {
		const open = vi.spyOn(window, 'open').mockReturnValue(window);
		db.offers = Array.from({ length: 11 }, (_, i) => makeOffer({ company: i === 0 ? 'Alfa' : `Firma ${i}` }));
		const { user } = renderRoute('/offers/active');
		await waitForOffers('Alfa');

		await user.click(screen.getByRole('checkbox', { name: 'Select all on this page' }));
		await user.click(within(bar()).getByRole('button', { name: /Open/ }));
		const dialog = await screen.findByRole('alertdialog');
		const question = within(dialog).getByText(/Open 11/).textContent;
		await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

		const result = { question, opened: open.mock.calls.length };
		const expected = { question: 'Open 11 offers in new tabs?', opened: 0 };

		expect(result).toEqual(expected);
	});
});
