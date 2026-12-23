// Whole-app tests: the offer list filters kept in the URL and sent to the API.
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { makeMeta, makeOffer } from '@/test/fixtures';
import { renderRoute } from '@/test/render';
import { api, db } from '@/test/mockDb';
import { server } from '@/test/server';
import { offerItem, offerItems, shownCompanies, tabs, cachedListParams, renderOffers } from '@/test/offerList';

describe('offer list – filters in the URL', () => {
	it('shows offers, stats and tab counters from the API', async () => {
		await renderOffers();

		const result = {
			stats: screen.getByText(/4 offers in the database/).textContent,
			offers: offerItems().length,
			count: screen.getByText('3 offers').textContent,
			starredCounter: within(within(tabs()).getByRole('link', { name: /Starred/ })).getByText('1').textContent,
			salary: within(offerItem('Gamma')).getByText(/14,000 PLN\/month/).textContent,
		};
		const expected = {
			stats: expect.stringMatching(/4 offers in the database/),
			offers: 3,
			count: '3 offers',
			starredCounter: '1',
			salary: expect.stringMatching(/14,000 PLN\/month/),
		};

		expect(result).toEqual(expected);
	});

	it('reloading the page keeps the filters: address -> form and the filtered results page', async () => {
		db.offers = [
			...Array.from({ length: 60 }, (_, i) =>
				makeOffer({
					uid: `m${i}`,
					title: `Python Dev ${i}`,
					company: `Pasuje ${i}`,
					status: 'applied',
					source: 'pracuj',
					remote: 1,
				}),
			),
			makeOffer({
				title: 'Python Dev',
				company: 'Inny portal',
				status: 'applied',
				source: 'justjoin',
				remote: 1,
			}),
			makeOffer({ title: 'Python Dev', company: 'Stacjonarna', status: 'applied', source: 'pracuj', remote: 0 }),
			makeOffer({ title: 'Java Dev', company: 'Inna fraza', status: 'applied', source: 'pracuj', remote: 1 }),
		];

		renderRoute('/offers/applied?q=python&sources=pracuj&remote=1&size=50&page=2');
		const range = (await screen.findByText('51–60 of 60')).textContent; // page 2 with 50 per page, matching only

		const result = {
			range,
			companies: shownCompanies(),
			phrase: (screen.getByDisplayValue('python') as HTMLInputElement).value,
			sourcePressed: screen.getByRole('button', { name: /pracuj\.pl/ }).getAttribute('aria-pressed'),
			remotePressed: screen.getByRole('button', { name: 'Remote' }).getAttribute('aria-pressed'),
			currentTab: within(tabs())
				.getByRole('link', { name: /Applied/ })
				.getAttribute('aria-current'),
		};
		const expected = {
			range: '51–60 of 60',
			companies: Array.from({ length: 10 }, (_, i) => `Pasuje ${50 + i}`),
			phrase: 'python',
			sourcePressed: 'true',
			remotePressed: 'true',
			currentTab: 'page',
		};

		expect(result).toEqual(expected);
	});

	it('a tab is a link: changes the path, keeps the filters and goes back to page 1', async () => {
		const { user, location } = await renderOffers('/offers/active?q=dev&page=2', 'Beta');

		await user.click(within(tabs()).getByRole('link', { name: /Starred/ }));
		await waitFor(() => expect(location()).toBe('/offers/starred?q=dev'));
		await waitFor(() => expect(shownCompanies()).toEqual(['Beta']));

		const result = { location: location(), companies: shownCompanies() };
		const expected = { location: '/offers/starred?q=dev', companies: ['Beta'] };

		expect(result).toEqual(expected);
	});

	it('search: phrase in the URL, narrowed results, and only ONE query for the phrase in the cache (debounce)', async () => {
		const { user, location, client } = await renderOffers();

		await user.type(screen.getByPlaceholderText(/Search:/), 'python');
		await waitFor(() => expect(shownCompanies()).toEqual(['Beta']));

		const result = {
			companies: shownCompanies(),
			location: location(),
			phrases: cachedListParams(client)
				.map(p => p.get('q'))
				.filter(Boolean),
		};
		const expected = {
			companies: ['Beta'],
			location: '/offers/active?q=python',
			phrases: ['python'], // not: "p", "py", "pyt"…
		};

		expect(result).toEqual(expected);
	});

	it('job board chip: filter in the URL and in the query', async () => {
		const { user, location } = await renderOffers();

		await user.click(screen.getByRole('button', { name: /pracuj\.pl/ }));
		await waitFor(() => expect(shownCompanies()).toEqual(['Beta']));

		const result = { companies: shownCompanies(), location: location() };
		const expected = { companies: ['Beta'], location: '/offers/active?sources=pracuj' };

		expect(result).toEqual(expected);
	});

	it('empty database -> a prompt to scrape offers', async () => {
		db.offers = [];
		const meta = makeMeta();
		server.use(http.get(api('/meta'), () => HttpResponse.json({ ...meta, stats: { ...meta.stats, total: 0 } })));

		renderRoute('/offers/active');

		const result = (await screen.findByText('No offers yet')).textContent;
		const expected = 'No offers yet';

		expect(result).toBe(expected);
	});

	it('API error -> a message instead of the list', async () => {
		server.use(http.get(api('/offers'), () => HttpResponse.json({ error: 'baza zablokowana' }, { status: 500 })));

		renderRoute('/offers/active');

		const result = (await screen.findByText(/baza zablokowana/)).textContent;
		const expected = /baza zablokowana/;

		expect(result).toMatch(expected);
	});
});
