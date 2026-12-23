// Whole-app tests (React Router routes + MSW backend mock), from the URL to the API requests.
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderRoute, waitForOffers } from '@/test/render';
import { db } from '@/test/mockDb';
import { offerItem, renderOffers } from '@/test/offerList';

describe('routes and views', () => {
	it('/ redirects to /offers/active', async () => {
		const { location } = renderRoute('/');
		await waitForOffers();

		const result = location();
		const expected = '/offers/active';

		expect(result).toBe(expected);
	});

	it('unknown tab -> /offers/active; unknown address -> 404 page', async () => {
		const bad = renderRoute('/offers/hacked');
		await waitForOffers();
		const badTabLocation = bad.location();
		bad.unmount();

		renderRoute('/nie-ma-takiej');
		const notFound = await screen.findByRole('heading', { name: 'Page not found' });

		const result = { badTabLocation, notFound: notFound.textContent };
		const expected = { badTabLocation: '/offers/active', notFound: 'Page not found' };

		expect(result).toEqual(expected);
	});

	it('menu: My CVs and Settings are separate views; "Offers" returns to the last view with filters', async () => {
		const { user, location } = await renderOffers('/offers/all?q=python&page=1', 'Beta');
		const nav = screen.getByRole('navigation', { name: 'Views' });

		await user.click(within(nav).getByRole('link', { name: /My CVs/ }));
		const cvHeading = (await screen.findByRole('heading', { name: 'My CVs' })).textContent;
		const cvLocation = location();
		await user.click(within(nav).getByRole('link', { name: /Settings/ }));
		const settingsHeading = (await screen.findByRole('heading', { name: 'Settings' })).textContent;
		await user.click(within(nav).getByRole('link', { name: 'Offers' }));
		await waitFor(() => expect(location()).toBe('/offers/all?q=python&page=1'));

		const result = { cvHeading, cvLocation, settingsHeading, offersLocation: location() };
		const expected = {
			cvHeading: 'My CVs',
			cvLocation: '/cv',
			settingsHeading: 'Settings',
			offersLocation: '/offers/all?q=python&page=1',
		};

		expect(result).toEqual(expected);
	});
});

describe('applying with the best-fitting CV', () => {
	it('"Apply" lists CVs from the best one with their skills and a file link; picking one opens the offer and saves the sent CV', async () => {
		const open = vi.spyOn(window, 'open').mockReturnValue(null);
		const { user } = await renderOffers();
		const gamma = offerItem('Gamma');
		const alfaApply = within(offerItem('Alfa')).queryByRole('button', { name: /Apply –/ });

		await user.click(within(gamma).getByRole('button', { name: 'Apply with the best CV: Data' }));
		const list = await screen.findByRole('list', { name: 'CV profiles from the best' });
		const rows = within(list).getAllByRole('listitem');
		const shown = {
			first: rows[0].textContent,
			second: rows[1].textContent,
			fileHref: within(rows[0]).getByRole('link', { name: 'Download CV file Data' }).getAttribute('href'),
		};
		await user.click(within(rows[0]).getByRole('button', { name: 'Apply with CV Data' }));
		const toast = (await screen.findByText('Applied with CV "Data"')).textContent;
		const sentCv = (await within(offerItem('Gamma')).findByText(/CV sent: Data/)).textContent;

		const result = { alfaApply, shown, openedWith: open.mock.lastCall, toast, sentCv };
		const expected = {
			alfaApply: null,
			shown: {
				first: expect.stringMatching(/Data.*82%.*best.*Have: SQL, Python.*Missing: Power BI/),
				second: expect.stringMatching(/Web.*31%Missing: SQL, Python.*no file/),
				fileHref: '/api/cv/cv1/file',
			},
			openedWith: [db.offers[2].url, '_blank', 'noopener,noreferrer'],
			toast: 'Applied with CV "Data"',
			sentCv: expect.stringMatching(/CV sent: Data/),
		};

		expect(result).toEqual(expected);
	});
});

describe('scraping offers', () => {
	it('start, progress, and after finishing with new offers – the "New" view (with the same filters)', async () => {
		const { user, location } = await renderOffers('/offers/active?q=sql&page=1');
		const scrapeButton = () => screen.getByRole('button', { name: /Fetch new offers/ }) as HTMLButtonElement;

		await user.click(scrapeButton());
		const progress = (await screen.findByText(/Fetching|Starting/)).textContent;
		const disabledWhileRunning = scrapeButton().disabled;
		const done = (await screen.findByText(/Done – 2 new offers/, {}, { timeout: 5000 })).textContent;
		await waitFor(() => expect(location()).toBe('/offers/fresh?q=sql'));

		const result = { progress, disabledWhileRunning, done, location: location() };
		const expected = {
			progress: expect.stringMatching(/Fetching|Starting/),
			disabledWhileRunning: true,
			done: expect.stringMatching(/Done – 2 new offers/),
			location: '/offers/fresh?q=sql',
		};

		expect(result).toEqual(expected);
	});
});
