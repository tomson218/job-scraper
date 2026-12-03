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
const tabs = () => screen.getByRole('navigation', { name: 'Sekcje ofert' });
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
		const notFound = await screen.findByRole('heading', { name: 'Nie ma takiej strony' });

		const result = { badTabLocation, notFound: notFound.textContent };
		const expected = { badTabLocation: '/offers/active', notFound: 'Nie ma takiej strony' };

		expect(result).toEqual(expected);
	});

	it('menu: Moje CV and Ustawienia are separate views; "Oferty" returns to the last view with filters', async () => {
		const { user, location } = await renderOffers('/offers/all?q=python&page=1', 'Beta');
		const nav = screen.getByRole('navigation', { name: 'Widoki' });

		await user.click(within(nav).getByRole('link', { name: /Moje CV/ }));
		const cvHeading = (await screen.findByRole('heading', { name: 'Moje CV' })).textContent;
		const cvLocation = location();
		await user.click(within(nav).getByRole('link', { name: /Ustawienia/ }));
		const settingsHeading = (await screen.findByRole('heading', { name: 'Ustawienia' })).textContent;
		await user.click(within(nav).getByRole('link', { name: /Oferty/ }));
		await waitFor(() => expect(location()).toBe('/offers/all?q=python&page=1'));

		const result = { cvHeading, cvLocation, settingsHeading, offersLocation: location() };
		const expected = {
			cvHeading: 'Moje CV',
			cvLocation: '/cv',
			settingsHeading: 'Ustawienia',
			offersLocation: '/offers/all?q=python&page=1',
		};

		expect(result).toEqual(expected);
	});
});

describe('offer list – filters in the URL', () => {
	it('shows offers, stats and tab counters from the API', async () => {
		await renderOffers();

		const result = {
			stats: screen.getByText(/4 ofert w bazie/).textContent,
			offers: offerItems().length,
			count: screen.getByText('3 ofert').textContent,
			starredCounter: within(within(tabs()).getByRole('link', { name: /Ulubione/ })).getByText('1').textContent,
			salary: within(offerItem('Gamma')).getByText(/14\s000 PLN\/mies\./).textContent,
		};
		const expected = {
			stats: expect.stringMatching(/4 ofert w bazie/),
			offers: 3,
			count: '3 ofert',
			starredCounter: '1',
			salary: expect.stringMatching(/14\s000 PLN\/mies\./),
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
		const range = (await screen.findByText('51–60 z 60')).textContent; // page 2 with 50 per page, matching only

		const result = {
			range,
			companies: shownCompanies(),
			phrase: (screen.getByDisplayValue('python') as HTMLInputElement).value,
			sourcePressed: screen.getByRole('button', { name: /pracuj\.pl/ }).getAttribute('aria-pressed'),
			remoteChecked: screen.getByRole('checkbox', { name: 'Zdalnie' }).getAttribute('aria-checked'),
			currentTab: within(tabs())
				.getByRole('link', { name: /Aplikowałem/ })
				.getAttribute('aria-current'),
		};
		const expected = {
			range: '51–60 z 60',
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

		await user.click(within(tabs()).getByRole('link', { name: /Ulubione/ }));
		await waitFor(() => expect(location()).toBe('/offers/starred?q=dev'));
		await waitFor(() => expect(shownCompanies()).toEqual(['Beta']));

		const result = { location: location(), companies: shownCompanies() };
		const expected = { location: '/offers/starred?q=dev', companies: ['Beta'] };

		expect(result).toEqual(expected);
	});

	it('search: phrase in the URL, narrowed results, and only ONE query for the phrase in the cache (debounce)', async () => {
		const { user, location, client } = await renderOffers();

		await user.type(screen.getByPlaceholderText(/Szukaj/), 'python');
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

		const result = (await screen.findByText('Pusto')).textContent;
		const expected = 'Pusto';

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
		const pages = screen.getByRole('navigation', { name: 'Strony ofert' });
		const nextPage = () => within(pages).getByRole('link', { name: 'Następna strona' });
		const page1 = {
			summary: screen.getByText('320 ofert · strona 1 z 3').textContent,
			range: screen.getByText('1–150 z 320').textContent,
			current: within(pages).getByRole('link', { name: 'Strona 1' }).getAttribute('aria-current'),
		};

		await user.click(within(pages).getByRole('link', { name: 'Strona 2' }));
		await waitFor(() => expect(location()).toBe('/offers/active?page=2'));
		const page2 = {
			location: location(),
			firstOffer: (await screen.findByText('Firma 150')).textContent,
			range: screen.getByText('151–300 z 320').textContent,
		};
		await user.click(nextPage());
		await waitFor(() => expect(location()).toBe('/offers/active?page=3'));
		const page3 = {
			location: location(),
			range: (await screen.findByText('301–320 z 320')).textContent,
			nextDisabled: nextPage().getAttribute('aria-disabled'),
		};

		const result = { page1, page2, page3 };
		const expected = {
			page1: { summary: '320 ofert · strona 1 z 3', range: '1–150 z 320', current: 'page' },
			page2: { location: '/offers/active?page=2', firstOffer: 'Firma 150', range: '151–300 z 320' },
			page3: { location: '/offers/active?page=3', range: '301–320 z 320', nextDisabled: 'true' },
		};

		expect(result).toEqual(expected);
	});

	it('changing offers per page -> size in the URL, back to page 1', async () => {
		db.offers = many(320);
		const { user, location } = await renderOffers('/offers/active?page=2', 'Firma 150');

		await user.click(screen.getByRole('combobox', { name: 'Ofert na stronie' }));
		await user.click(await screen.findByRole('option', { name: '50' }));
		await waitFor(() => expect(location()).toBe('/offers/active?size=50'));
		const summary = (await screen.findByText('320 ofert · strona 1 z 7')).textContent;

		const result = { location: location(), summary, range: screen.getByText('1–50 z 320').textContent };
		const expected = {
			location: '/offers/active?size=50',
			summary: '320 ofert · strona 1 z 7',
			range: '1–50 z 320',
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

		await user.click(screen.getAllByRole('checkbox', { name: 'Zaznacz ofertę' })[0]);
		await user.click(screen.getByRole('link', { name: 'Strona 2' }));
		await screen.findByText('Firma 150');

		const result = screen.getByRole('toolbar', { name: 'Akcje na zaznaczonych' }).textContent;
		const expected = expect.stringContaining('Zaznaczono: 1');

		expect(result).toEqual(expected);
	});
});

describe('offer actions', () => {
	it('star: PATCH starred=1 and the change is visible at once', async () => {
		const { user } = await renderOffers();
		const star = within(offerItem('Alfa')).getByRole('button', { name: 'Ulubiona' });
		const pressedBefore = star.getAttribute('aria-pressed');

		await user.click(star);
		const pressedAfter = star.getAttribute('aria-pressed'); // at once (optimistic)
		await user.click(within(tabs()).getByRole('link', { name: /Ulubione/ }));
		await waitFor(() => expect(shownCompanies()).toEqual(['Alfa', 'Beta'])); // saved on the server

		const result = { pressedBefore, pressedAfter, starred: shownCompanies() };
		const expected = { pressedBefore: 'false', pressedAfter: 'true', starred: ['Alfa', 'Beta'] };

		expect(result).toEqual(expected);
	});

	it('rejecting removes the offer from the "Do przejrzenia" tab', async () => {
		const { user } = await renderOffers();

		await user.click(within(offerItem('Alfa')).getByRole('button', { name: 'Odrzuć (nie dla mnie)' }));
		await waitFor(() => expect(screen.queryByText('Alfa')).not.toBeInTheDocument());
		const toast = (await screen.findByText('Odrzucono')).textContent;
		await user.click(within(tabs()).getByRole('link', { name: /Odrzucone/ }));
		await waitFor(() => expect(shownCompanies()).toEqual(['Alfa']));

		const result = { toast, rejected: shownCompanies() };
		const expected = { toast: 'Odrzucono', rejected: ['Alfa'] };

		expect(result).toEqual(expected);
	});

	it('a failed save rolls the change back and shows an error', async () => {
		server.use(http.patch(api('/offers/:uid'), () => HttpResponse.json({ error: 'dysk pełny' }, { status: 500 })));
		const { user } = await renderOffers();

		await user.click(within(offerItem('Alfa')).getByRole('button', { name: 'Odrzuć (nie dla mnie)' }));
		const error = (await screen.findByText(/Nie zapisano: dysk pełny/)).textContent;

		const result = { error, offer: screen.getByText('Alfa').textContent };
		const expected = { error: expect.stringMatching(/Nie zapisano: dysk pełny/), offer: 'Alfa' };

		expect(result).toEqual(expected);
	});

	it('note: saved through a dialog', async () => {
		const { user } = await renderOffers();

		await user.click(within(offerItem('Beta')).getByRole('button', { name: 'Notatka' }));
		const dialog = await screen.findByRole('dialog');
		await user.type(within(dialog).getByRole('textbox'), 'rozmowa w piątek');
		await user.click(within(dialog).getByRole('button', { name: 'Zapisz' }));
		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

		const result = (await within(offerItem('Beta')).findByText('rozmowa w piątek')).textContent;
		const expected = 'rozmowa w piątek';

		expect(result).toBe(expected);
	});

	it('Shift+click selects a range; "Przenieś do…" moves the selected offers to the chosen section', async () => {
		const { user } = await renderOffers();
		const boxes = screen.getAllByRole('checkbox', { name: 'Zaznacz ofertę' });

		await user.click(boxes[0]);
		await user.keyboard('{Shift>}');
		await user.click(boxes[2]);
		await user.keyboard('{/Shift}');
		const bar = screen.getByRole('toolbar', { name: 'Akcje na zaznaczonych' });
		const selected = within(bar).getByText(/Zaznaczono: 3/).textContent;
		const move = within(bar).getByRole('button', { name: 'Przenieś' }) as HTMLButtonElement;
		const moveDisabledBeforeSection = move.disabled; // pick a section first
		await user.click(within(bar).getByRole('combobox', { name: 'Przenieś do sekcji' }));
		await user.click(await screen.findByRole('option', { name: 'Aplikowałem' }));
		await user.click(move);
		const toast = (await screen.findByText('Zmieniono 3 ofert')).textContent;
		await waitFor(() => expect(screen.queryByRole('toolbar')).not.toBeInTheDocument());
		await user.click(within(tabs()).getByRole('link', { name: /Aplikowałem/ }));
		await waitFor(() => expect(shownCompanies()).toEqual(['Alfa', 'Beta', 'Gamma']));

		const result = { selected, moveDisabledBeforeSection, toast, applied: shownCompanies() };
		const expected = {
			selected: expect.stringMatching(/Zaznaczono: 3/),
			moveDisabledBeforeSection: true,
			toast: 'Zmieniono 3 ofert',
			applied: ['Alfa', 'Beta', 'Gamma'],
		};

		expect(result).toEqual(expected);
	});

	it('Esc clears the selection', async () => {
		const { user } = await renderOffers();

		await user.click(screen.getAllByRole('checkbox', { name: 'Zaznacz ofertę' })[0]);
		const toolbarBefore = screen.getByRole('toolbar').getAttribute('role');
		await user.keyboard('{Escape}');

		const result = { toolbarBefore, toolbarAfter: screen.queryByRole('toolbar') };
		const expected = { toolbarBefore: 'toolbar', toolbarAfter: null };

		expect(result).toEqual(expected);
	});

	it('"Zaznacz wszystkie pasujące" covers offers from all pages; moving many to hidden needs a confirmation', async () => {
		db.offers = Array.from({ length: 160 }, (_, i) =>
			makeOffer({ uid: `u${i}`, company: i === 0 ? 'Alfa' : `Firma ${i}` }),
		);
		const { user } = await renderOffers();
		const summaryBefore = screen.getByText('160 ofert · strona 1 z 2').textContent;

		await user.click(screen.getByRole('button', { name: /Zaznacz wszystkie pasujące do filtrów \(160\)/ }));
		const bar = await screen.findByRole('toolbar', { name: 'Akcje na zaznaczonych' });
		const selected = within(bar).getByText('Zaznaczono: 160 (wszystkie pasujące)').textContent;
		await user.click(within(bar).getByRole('combobox', { name: 'Przenieś do sekcji' }));
		await user.click(await screen.findByRole('option', { name: 'Ukryte' }));
		await user.click(within(bar).getByRole('button', { name: 'Przenieś' }));
		const dialogText = (await screen.findByRole('alertdialog')).textContent ?? '';
		const dialog = {
			asksToMove: dialogText.includes('Przenieść 160 ofert do „Ukryta”?'),
			mentionsOtherPages: dialogText.includes('także z innych stron'),
		};
		await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Anuluj' }));
		const summaryAfterCancel = screen.getByText('160 ofert · strona 1 z 2').textContent; // nothing changed
		await user.click(within(bar).getByRole('combobox', { name: 'Przenieś do sekcji' }));
		await user.click(await screen.findByRole('option', { name: 'Ukryte' }));
		await user.click(within(bar).getByRole('button', { name: 'Przenieś' }));
		await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Tak' }));
		const toast = (await screen.findByText('Zmieniono 160 ofert')).textContent; // also the 10 offers from page 2
		const emptyList = (await screen.findByText(/Nic nie pasuje do filtrów/)).textContent;

		const result = { summaryBefore, selected, dialog, summaryAfterCancel, toast, emptyList };
		const expected = {
			summaryBefore: '160 ofert · strona 1 z 2',
			selected: 'Zaznaczono: 160 (wszystkie pasujące)',
			dialog: { asksToMove: true, mentionsOtherPages: true },
			summaryAfterCancel: '160 ofert · strona 1 z 2',
			toast: 'Zmieniono 160 ofert',
			emptyList: expect.stringMatching(/Nic nie pasuje do filtrów/),
		};

		expect(result).toEqual(expected);
	});

	it('changing filters (another tab) clears the selection', async () => {
		const { user } = await renderOffers();

		await user.click(screen.getByRole('button', { name: /Zaznacz wszystkie pasujące/ }));
		const toolbarBefore = (await screen.findByRole('toolbar')).getAttribute('role');
		await user.click(within(tabs()).getByRole('link', { name: /Ulubione/ }));
		await waitFor(() => expect(screen.queryByRole('toolbar')).not.toBeInTheDocument());

		const result = { toolbarBefore, toolbarAfter: screen.queryByRole('toolbar') };
		const expected = { toolbarBefore: 'toolbar', toolbarAfter: null };

		expect(result).toEqual(expected);
	});
});

describe('applying with the best-fitting CV', () => {
	it('"Aplikuj" lists CVs from the best one with a file link; picking one opens the offer and saves the sent CV', async () => {
		const open = vi.spyOn(window, 'open').mockReturnValue(null);
		const { user } = await renderOffers();
		const gamma = offerItem('Gamma');
		const alfaApply = within(offerItem('Alfa')).queryByRole('button', { name: /Aplikuj –/ });

		await user.click(within(gamma).getByRole('button', { name: 'Aplikuj – najlepsze CV: Data' }));
		const list = await screen.findByRole('list', { name: 'Profile CV od najlepszego' });
		const rows = within(list).getAllByRole('listitem');
		const shown = {
			first: rows[0].textContent,
			second: rows[1].textContent,
			fileHref: within(rows[0]).getByRole('link', { name: 'Pobierz plik CV Data' }).getAttribute('href'),
		};
		await user.click(within(rows[0]).getByRole('button', { name: 'Aplikuj z CV Data' }));
		const toast = (await screen.findByText('Aplikowano z CV „Data”')).textContent;
		const sentCv = (await within(offerItem('Gamma')).findByText(/wysłane CV: Data/)).textContent;

		const result = { alfaApply, shown, openedWith: open.mock.lastCall, toast, sentCv };
		const expected = {
			alfaApply: null,
			shown: {
				first: expect.stringMatching(/Data.*82%.*najlepsze/),
				second: expect.stringMatching(/Web.*31%.*bez pliku/),
				fileHref: '/api/cv/cv1/file',
			},
			openedWith: [db.offers[2].url, '_blank', 'noopener,noreferrer'],
			toast: 'Aplikowano z CV „Data”',
			sentCv: expect.stringMatching(/wysłane CV: Data/),
		};

		expect(result).toEqual(expected);
	});
});

describe('scraping offers', () => {
	it('start, progress, and after finishing with new offers – the "Nowe" view (with the same filters)', async () => {
		const { user, location } = await renderOffers('/offers/active?q=sql&page=1');
		const scrapeButton = () => screen.getByRole('button', { name: /Pobierz nowe oferty/ }) as HTMLButtonElement;

		await user.click(scrapeButton());
		const progress = (await screen.findByText(/Pobieram|Uruchamiam/)).textContent;
		const disabledWhileRunning = scrapeButton().disabled;
		const done = (await screen.findByText(/Gotowe – 2 nowych ofert/, {}, { timeout: 5000 })).textContent;
		await waitFor(() => expect(location()).toBe('/offers/fresh?q=sql'));

		const result = { progress, disabledWhileRunning, done, location: location() };
		const expected = {
			progress: expect.stringMatching(/Pobieram|Uruchamiam/),
			disabledWhileRunning: true,
			done: expect.stringMatching(/Gotowe – 2 nowych ofert/),
			location: '/offers/fresh?q=sql',
		};

		expect(result).toEqual(expected);
	});
});
