import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EnglishBadge } from '@/features/offers/components/EnglishBadge';
import type { Offer } from '@/features/offers/types/offer';
import { makeOffer } from '@/test/fixtures';
import { renderRoute, renderWithProviders, waitForOffers } from '@/test/render';
import { db } from '@/test/server';

describe('EnglishBadge', () => {
	it.each([
		['a', 'EN A1/A2'],
		['b', 'EN B1/B2'],
		['c', 'EN C1/C2'],
		['', 'EN no info'],
		[null, 'EN no info'],
	] as [Offer['english'], string][])('level %o -> "%s"', (english, expected) => {
		renderWithProviders(<EnglishBadge english={english} />);

		const result = screen.getByText(/^EN /).textContent?.trim();

		expect(result).toBe(expected);
	});

	it('tells "not stated" apart from "page not read yet" in the tooltip', () => {
		renderWithProviders(
			<>
				<EnglishBadge english='' />
				<EnglishBadge english={null} />
			</>,
		);
		const [notStated, notRead] = screen.getAllByText('EN no info');

		const result = [notStated.getAttribute('title'), notRead.getAttribute('title')];
		const expected = [
			'The offer does not state the required English level',
			'The offer page has not been read yet – the level appears after the "still online" check',
		];

		expect(result).toEqual(expected);
	});

	it('is shown on every offer in the list', async () => {
		db.offers = [makeOffer({ company: 'Alfa', english: 'c' }), makeOffer({ company: 'Beta', english: null })];
		renderRoute('/offers/all');
		await waitForOffers('Alfa');
		const item = (company: string) => screen.getByText(company).closest('li[data-uid]') as HTMLElement;

		const result = {
			alfa: within(item('Alfa')).getByText(/^EN /).textContent?.trim(),
			beta: within(item('Beta')).getByText(/^EN /).textContent?.trim(),
		};
		const expected = { alfa: 'EN C1/C2', beta: 'EN no info' };

		expect(result).toEqual(expected);
	});
});
