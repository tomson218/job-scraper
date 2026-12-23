// Whole-app tests: paging through the offer list.
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import { db } from '@/test/mockDb';
import { renderOffers } from '@/test/offerList';

describe('offer list – pagination', () => {
	const many = (n: number) =>
		Array.from({ length: n }, (_, i) => makeOffer({ uid: `u${i}`, company: i === 0 ? 'Alfa' : `Firma ${i}` }));

	it('pages 1, 2, 3… as links; the page in the URL and in the query (offset)', async () => {
		db.offers = many(320);
		const { user, location } = await renderOffers();
		const pages = screen.getByRole('navigation', { name: 'Offer pages' });
		const nextPage = () => within(pages).getByRole('link', { name: 'Next page' });
		const page1 = {
			summary: screen.getByText('320 offers · page 1 of 3').textContent,
			range: screen.getByText('1–150 of 320').textContent,
			current: within(pages).getByRole('link', { name: 'Page 1' }).getAttribute('aria-current'),
		};

		await user.click(within(pages).getByRole('link', { name: 'Page 2' }));
		await waitFor(() => expect(location()).toBe('/offers/active?page=2'));
		const page2 = {
			location: location(),
			firstOffer: (await screen.findByText('Firma 150')).textContent,
			range: screen.getByText('151–300 of 320').textContent,
		};
		await user.click(nextPage());
		await waitFor(() => expect(location()).toBe('/offers/active?page=3'));
		const page3 = {
			location: location(),
			range: (await screen.findByText('301–320 of 320')).textContent,
			nextDisabled: nextPage().getAttribute('aria-disabled'),
		};

		const result = { page1, page2, page3 };
		const expected = {
			page1: { summary: '320 offers · page 1 of 3', range: '1–150 of 320', current: 'page' },
			page2: { location: '/offers/active?page=2', firstOffer: 'Firma 150', range: '151–300 of 320' },
			page3: { location: '/offers/active?page=3', range: '301–320 of 320', nextDisabled: 'true' },
		};

		expect(result).toEqual(expected);
	});

	it('changing offers per page -> size in the URL, back to page 1', async () => {
		db.offers = many(320);
		const { user, location } = await renderOffers('/offers/active?page=2', 'Firma 150');

		await user.click(screen.getByRole('combobox', { name: 'Offers per page' }));
		await user.click(await screen.findByRole('option', { name: '50' }));
		await waitFor(() => expect(location()).toBe('/offers/active?size=50'));
		const summary = (await screen.findByText('320 offers · page 1 of 7')).textContent;

		const result = { location: location(), summary, range: screen.getByText('1–50 of 320').textContent };
		const expected = {
			location: '/offers/active?size=50',
			summary: '320 offers · page 1 of 7',
			range: '1–50 of 320',
		};

		expect(result).toEqual(expected);
	});

	it('a page out of range (e.g. an old link) -> the last existing one', async () => {
		const { location } = await renderOffers('/offers/active?page=9');

		await waitFor(() => expect(location()).toBe('/offers/active'));

		const result = location();
		const expected = '/offers/active';

		expect(result).toBe(expected);
	});

	it('the selection stays after moving to another page', async () => {
		db.offers = many(160);
		const { user } = await renderOffers();

		await user.click(screen.getAllByRole('checkbox', { name: 'Select offer' })[0]);
		await user.click(screen.getByRole('link', { name: 'Page 2' }));
		await screen.findByText('Firma 150');

		const result = screen.getByRole('toolbar', { name: 'Actions on selected' }).textContent;
		const expected = expect.stringContaining('Selected: 1');

		expect(result).toEqual(expected);
	});
});
