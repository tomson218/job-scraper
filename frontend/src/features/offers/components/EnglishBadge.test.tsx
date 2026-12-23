import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { EnglishBadge } from '@/features/offers/components/EnglishBadge';
import type { Offer } from '@/features/offers/types/offer';
import { makeOffer } from '@/test/fixtures';
import { renderRoute, renderWithProviders, waitForOffers } from '@/test/render';
import { db } from '@/test/mockDb';

describe('EnglishBadge', () => {
	it.each([
		['a', 'English A1/A2'],
		['b', 'English B1/B2'],
		['c', 'English C1/C2'],
		['', 'English: not stated'],
		[null, 'English: not stated'],
	] as [Offer['english'], string][])('level %o -> "%s"', (english, expected) => {
		renderWithProviders(<EnglishBadge english={english} />);

		const result = screen.getByText(/^English/).textContent?.trim();

		expect(result).toBe(expected);
	});

	it('tells "not stated" apart from "page not read yet" in the tooltip', () => {
		renderWithProviders(
			<>
				<EnglishBadge english='' />
				<EnglishBadge english={null} />
			</>,
		);
		const [notStated, notRead] = screen.getAllByText('English: not stated');

		const result = [notStated.getAttribute('title'), notRead.getAttribute('title')];
		const expected = [
			'The offer does not state the required English level',
			'The offer page has not been read yet. The level appears after the "still online" check',
		];

		expect(result).toEqual(expected);
	});

	it('is shown on every offer in the list', async () => {
		db.offers = [makeOffer({ company: 'Alfa', english: 'c' }), makeOffer({ company: 'Beta', english: null })];
		renderRoute('/offers/all');
		await waitForOffers('Alfa');
		const item = (company: string) => screen.getByText(company).closest('li[data-uid]') as HTMLElement;

		const result = {
			alfa: within(item('Alfa'))
				.getByText(/^English/)
				.textContent?.trim(),
			beta: within(item('Beta'))
				.getByText(/^English/)
				.textContent?.trim(),
		};
		const expected = { alfa: 'English C1/C2', beta: 'English: not stated' };

		expect(result).toEqual(expected);
	});
});
