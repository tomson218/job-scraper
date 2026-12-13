// Whole-app tests (React Router routes + MSW backend mock), from the URL to the API requests.
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it, vi } from 'vitest';
import { offerKeys } from '@/features/offers/api/keys';
import { makeOffer } from '@/test/fixtures';
import { renderRoute, waitForOffers } from '@/test/render';
import { api, db, server } from '@/test/server';

const offerItem = (company: string) => screen.getByText(company).closest('li')!;
const offerItems = () => screen.getAllByRole('listitem').filter(li => li.dataset.uid);
const shownCompanies = () =>
	offerItems().map(li => within(li).getByRole('heading').nextElementSibling!.textContent!.split('·')[0].trim());
const tabs = () => screen.getByRole('navigation', { name: 'Offer sections' });
/** Offer list query params kept in the TanStack Query cache (key = API URL params). */
const cachedListParams = (client: ReturnType<typeof renderRoute>['client']) =>
	client
		.getQueryCache()
		.findAll({ queryKey: offerKeys.lists() })
		.map(q => new URLSearchParams(String(q.queryKey[2])));

async function renderOffers(path = '/offers/active', firstCompany = 'Alfa') {
	const r = renderRoute(path);
	await waitForOffers(firstCompany);
	return r;
}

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
			remoteChecked: screen.getByRole('checkbox', { name: 'Remote' }).getAttribute('aria-checked'),
			currentTab: within(tabs())
				.getByRole('link', { name: /Applied/ })
				.getAttribute('aria-current'),
		};
		const expected = {
			range: '51–60 of 60',
			companies: Array.from({ length: 10 }, (_, i) => `Pasuje ${50 + i}`),
			phrase: 'python',
			sourcePressed: 'true',
			remoteChecked: 'true',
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

		renderRoute('/offers/active');

		const result = (await screen.findByText('Empty')).textContent;
		const expected = 'Empty';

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

describe('offer actions', () => {
	it('star: PATCH starred=1 and the change is visible at once', async () => {
		const { user } = await renderOffers();
		const star = within(offerItem('Alfa')).getByRole('button', { name: 'Starred' });
		const pressedBefore = star.getAttribute('aria-pressed');

		await user.click(star);
		const pressedAfter = star.getAttribute('aria-pressed'); // at once (optimistic)
		await user.click(within(tabs()).getByRole('link', { name: /Starred/ }));
		await waitFor(() => expect(shownCompanies()).toEqual(['Alfa', 'Beta'])); // saved on the server

		const result = { pressedBefore, pressedAfter, starred: shownCompanies() };
		const expected = { pressedBefore: 'false', pressedAfter: 'true', starred: ['Alfa', 'Beta'] };

		expect(result).toEqual(expected);
	});

	it('rejecting removes the offer from the "To review" tab', async () => {
		const { user } = await renderOffers();

		await user.click(within(offerItem('Alfa')).getByRole('button', { name: 'Reject (not for me)' }));
		await waitFor(() => expect(screen.queryByText('Alfa')).not.toBeInTheDocument());
		const toast = (await screen.findByText('Offer rejected')).textContent;
		await user.click(within(tabs()).getByRole('link', { name: /Rejected/ }));
		await waitFor(() => expect(shownCompanies()).toEqual(['Alfa']));

		const result = { toast, rejected: shownCompanies() };
		const expected = { toast: 'Offer rejected', rejected: ['Alfa'] };

		expect(result).toEqual(expected);
	});

	it('a failed save rolls the change back and shows an error', async () => {
		server.use(http.patch(api('/offers/:uid'), () => HttpResponse.json({ error: 'disk full' }, { status: 500 })));
		const { user } = await renderOffers();

		await user.click(within(offerItem('Alfa')).getByRole('button', { name: 'Reject (not for me)' }));
		const error = (await screen.findByText(/Not saved: disk full/)).textContent;

		const result = { error, offer: screen.getByText('Alfa').textContent };
		const expected = { error: expect.stringMatching(/Not saved: disk full/), offer: 'Alfa' };

		expect(result).toEqual(expected);
	});

	it('note: saved through a dialog', async () => {
		const { user } = await renderOffers();

		await user.click(within(offerItem('Beta')).getByRole('button', { name: 'Note' }));
		const dialog = await screen.findByRole('dialog');
		await user.type(within(dialog).getByRole('textbox'), 'rozmowa w piątek');
		await user.click(within(dialog).getByRole('button', { name: 'Save' }));
		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

		const result = (await within(offerItem('Beta')).findByText('rozmowa w piątek')).textContent;
		const expected = 'rozmowa w piątek';

		expect(result).toBe(expected);
	});

	it('Shift+click selects a range; "Move to…" moves the selected offers to the chosen section', async () => {
		const { user } = await renderOffers();
		const boxes = screen.getAllByRole('checkbox', { name: 'Select offer' });

		await user.click(boxes[0]);
		await user.keyboard('{Shift>}');
		await user.click(boxes[2]);
		await user.keyboard('{/Shift}');
		const bar = screen.getByRole('toolbar', { name: 'Actions on selected' });
		const selected = within(bar).getByText(/Selected: 3/).textContent;
		const move = within(bar).getByRole('button', { name: 'Move' }) as HTMLButtonElement;
		const moveDisabledBeforeSection = move.disabled; // pick a section first
		await user.click(within(bar).getByRole('combobox', { name: 'Move to section' }));
		await user.click(await screen.findByRole('option', { name: 'Applied' }));
		await user.click(move);
		const toast = (await screen.findByText('Changed 3 offers')).textContent;
		await waitFor(() => expect(screen.queryByRole('toolbar')).not.toBeInTheDocument());
		await user.click(within(tabs()).getByRole('link', { name: /Applied/ }));
		await waitFor(() => expect(shownCompanies()).toEqual(['Alfa', 'Beta', 'Gamma']));

		const result = { selected, moveDisabledBeforeSection, toast, applied: shownCompanies() };
		const expected = {
			selected: expect.stringMatching(/Selected: 3/),
			moveDisabledBeforeSection: true,
			toast: 'Changed 3 offers',
			applied: ['Alfa', 'Beta', 'Gamma'],
		};

		expect(result).toEqual(expected);
	});

	it('Esc clears the selection', async () => {
		const { user } = await renderOffers();

		await user.click(screen.getAllByRole('checkbox', { name: 'Select offer' })[0]);
		const toolbarBefore = screen.getByRole('toolbar').getAttribute('role');
		await user.keyboard('{Escape}');

		const result = { toolbarBefore, toolbarAfter: screen.queryByRole('toolbar') };
		const expected = { toolbarBefore: 'toolbar', toolbarAfter: null };

		expect(result).toEqual(expected);
	});

	it('"Select all matching" covers offers from all pages; moving many to hidden needs a confirmation', async () => {
		db.offers = Array.from({ length: 160 }, (_, i) =>
			makeOffer({ uid: `u${i}`, company: i === 0 ? 'Alfa' : `Firma ${i}` }),
		);
		const { user } = await renderOffers();
		const summaryBefore = screen.getByText('160 offers · page 1 of 2').textContent;

		await user.click(screen.getByRole('button', { name: /Select all matching the filters \(160\)/ }));
		const bar = await screen.findByRole('toolbar', { name: 'Actions on selected' });
		const selected = within(bar).getByText('Selected: 160 (all matching)').textContent;
		await user.click(within(bar).getByRole('combobox', { name: 'Move to section' }));
		await user.click(await screen.findByRole('option', { name: 'Hidden' }));
		await user.click(within(bar).getByRole('button', { name: 'Move' }));
		const dialogText = (await screen.findByRole('alertdialog')).textContent ?? '';
		const dialog = {
			asksToMove: dialogText.includes('Move 160 offers to "Hidden"?'),
			mentionsOtherPages: dialogText.includes('also on other pages'),
		};
		await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));
		const summaryAfterCancel = screen.getByText('160 offers · page 1 of 2').textContent; // nothing changed
		await user.click(within(bar).getByRole('combobox', { name: 'Move to section' }));
		await user.click(await screen.findByRole('option', { name: 'Hidden' }));
		await user.click(within(bar).getByRole('button', { name: 'Move' }));
		await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Yes' }));
		const toast = (await screen.findByText('Changed 160 offers')).textContent; // also the 10 offers from page 2
		const emptyList = (await screen.findByText(/Nothing matches the filters/)).textContent;

		const result = { summaryBefore, selected, dialog, summaryAfterCancel, toast, emptyList };
		const expected = {
			summaryBefore: '160 offers · page 1 of 2',
			selected: 'Selected: 160 (all matching)',
			dialog: { asksToMove: true, mentionsOtherPages: true },
			summaryAfterCancel: '160 offers · page 1 of 2',
			toast: 'Changed 160 offers',
			emptyList: expect.stringMatching(/Nothing matches the filters/),
		};

		expect(result).toEqual(expected);
	});

	it('changing filters (another tab) clears the selection', async () => {
		const { user } = await renderOffers();

		await user.click(screen.getByRole('button', { name: /Select all matching/ }));
		const toolbarBefore = (await screen.findByRole('toolbar')).getAttribute('role');
		await user.click(within(tabs()).getByRole('link', { name: /Starred/ }));
		await waitFor(() => expect(screen.queryByRole('toolbar')).not.toBeInTheDocument());

		const result = { toolbarBefore, toolbarAfter: screen.queryByRole('toolbar') };
		const expected = { toolbarBefore: 'toolbar', toolbarAfter: null };

		expect(result).toEqual(expected);
	});
});

describe('applying with the best-fitting CV', () => {
	it('"Apply" lists CVs from the best one with their skills and a file link; picking one opens the offer and saves the sent CV', async () => {
		const open = vi.spyOn(window, 'open').mockReturnValue(null);
		const { user } = await renderOffers();
		const gamma = offerItem('Gamma');
		const alfaApply = within(offerItem('Alfa')).queryByRole('button', { name: /Apply –/ });

		await user.click(within(gamma).getByRole('button', { name: 'Apply – best CV: Data' }));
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
