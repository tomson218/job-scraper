// Offer list view: the "Remote" tab, job groups, follow-up, employer link, keyboard shortcuts, rules.
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import { renderRoute, waitForOffers } from '@/test/render';
import { db } from '@/test/server';

const offerItem = (company: string) => screen.getByText(company).closest('li')!;
const findOffer = (uid: string) => db.offers.find(o => o.uid === uid)!;
const shownCount = () => screen.getAllByRole('listitem').filter(li => li.dataset.uid).length;
const hasText = (container: HTMLElement, text: string | RegExp) => within(container).queryByText(text) !== null;

async function renderOffers(path = '/offers/active', firstCompany = 'Alfa') {
	const r = renderRoute(path);
	await waitForOffers(firstCompany);
	return r;
}

describe('tabs and job groups', () => {
	it('the "Remote" tab shows only remote offers from Poland', async () => {
		db.offers.push(makeOffer({ uid: 'abroad', company: 'Lizbona', remote: 1, abroad: 1 }));
		await renderOffers('/offers/remote', 'Beta');

		const result = { shown: shownCount(), abroadShown: hasText(document.body, 'Lizbona') };
		const expected = { shown: 1, abroadShown: false };

		expect(result).toEqual(expected);
	});

	it('a group chip filters the list and goes to the URL', async () => {
		db.offers.push(makeOffer({ uid: 'm', title: 'Magazynier', company: 'Hurtownia' }));
		const { user, location } = await renderOffers();
		const groups = screen.getByRole('navigation', { name: 'Job title groups' });

		await user.click(within(groups).getByRole('button', { name: /Magazyn/ }));
		await waitFor(() => expect(shownCount()).toBe(1));

		const result = { shown: shownCount(), groupOfferShown: hasText(document.body, 'Hurtownia'), url: location() };
		const expected = { shown: 1, groupOfferShown: true, url: '/offers/active?group=Magazyn' };

		expect(result).toEqual(expected);
	});
});

describe('English level', () => {
	it('English chips filter by the required level and go to the URL', async () => {
		db.offers.push(makeOffer({ uid: 'en', company: 'Anglo', english: 'c' }));
		const { user, location } = await renderOffers();
		const english = screen.getByRole('group', { name: 'English' });

		await user.click(within(english).getByRole('button', { name: 'C1–C2' }));
		await waitFor(() => expect(shownCount()).toBe(1));

		const result = { anglo: hasText(document.body, 'Anglo'), url: location() };
		const expected = { anglo: true, url: '/offers/active?english=c' };

		expect(result).toEqual(expected);
	});
});

describe('online check of a tab', () => {
	it('"Check this tab" on the Remote tab sends only the remote offers', async () => {
		const { user } = await renderOffers('/offers/remote', 'Beta');
		const remoteUids = db.offers.filter(o => o.remote && !o.abroad).map(o => o.uid);

		await user.click(screen.getByRole('button', { name: 'Check this tab' }));
		await waitFor(() => expect(db.lastAliveUids).toBeDefined());

		const result = db.lastAliveUids;
		const expected = remoteUids;

		expect(result).toEqual(expected);
	});
});

describe('working time', () => {
	it('a working-time chip filters the list, goes to the URL, and the offer shows its badge', async () => {
		db.offers.push(makeOffer({ uid: 'p', company: 'Pół etatu sp.', employment: ['part'] }));
		const { user, location } = await renderOffers();
		const workingTime = screen.getByRole('group', { name: 'Working time' });

		await user.click(within(workingTime).getByRole('button', { name: 'Part-time' }));
		await waitFor(() => expect(shownCount()).toBe(1));

		const result = { badgeShown: hasText(offerItem('Pół etatu sp.'), 'Part-time'), url: location() };
		const expected = { badgeShown: true, url: '/offers/active?employment=part' };

		expect(result).toEqual(expected);
	});
});

describe('follow-up and employer link', () => {
	it('an offer awaiting a reply: badge, and "Interview" moves it to the new tab', async () => {
		Object.assign(findOffer('a'), { status: 'applied', followup_due: 16 });
		const { user } = await renderOffers('/offers/applied');
		const item = offerItem('Alfa');
		const badgeShown = hasText(item, /16 days without a reply/);

		await user.click(within(item).getByRole('button', { name: 'Interview' }));
		await waitFor(() => expect(findOffer('a').status).toBe('interview'));

		const result = { badgeShown, status: findOffer('a').status };
		const expected = { badgeShown: true, status: 'interview' };

		expect(result).toEqual(expected);
	});

	it('"Sent a reminder" saves a note and removes the badge', async () => {
		Object.assign(findOffer('a'), { status: 'applied', followup_due: 20 });
		const { user } = await renderOffers('/offers/applied');

		await user.click(within(offerItem('Alfa')).getByRole('button', { name: /Sent a reminder/ }));
		await waitFor(() => expect(hasText(document.body, /days without a reply/)).toBe(false));

		const result = { badgeShown: hasText(document.body, /days without a reply/), note: findOffer('a').note };
		const expected = { badgeShown: false, note: expect.stringContaining('reminder') };

		expect(result).toEqual(expected);
	});

	it('no link: "search at employer" + adding a link by hand; with a link: "Apply at employer"', async () => {
		const { user } = await renderOffers();
		const item = offerItem('Alfa');
		const searchHref = within(item)
			.getByRole('link', { name: /search at employer/ })
			.getAttribute('href');

		await user.click(within(item).getByRole('button', { name: 'add link' }));
		const input = await screen.findByRole('textbox', { name: /Offer address/ });
		await user.type(input, 'ftp://zle');
		const saveDisabledForInvalidUrl = screen.getByRole('button', { name: 'Save' }).matches(':disabled');
		await user.clear(input);
		await user.type(input, 'https://kariera.alfa.pl/1');
		await user.click(screen.getByRole('button', { name: 'Save' }));
		await waitFor(() => expect(findOffer('a').company_url).toBe('https://kariera.alfa.pl/1'));
		const applyLink = await within(offerItem('Alfa')).findByRole('link', { name: /Apply at employer/ });

		const result = {
			searchHref,
			saveDisabledForInvalidUrl,
			companyUrl: findOffer('a').company_url,
			applyHref: applyLink.getAttribute('href'),
		};
		const expected = {
			searchHref: expect.stringContaining('google'),
			saveDisabledForInvalidUrl: true,
			companyUrl: 'https://kariera.alfa.pl/1',
			applyHref: 'https://kariera.alfa.pl/1',
		};

		expect(result).toEqual(expected);
	});

	it('"? experience" only on starred offers without given years; known years always', async () => {
		Object.assign(findOffer('a'), { req_years: 2 });
		await renderOffers();

		const result = {
			alfaYears: hasText(offerItem('Alfa'), /requires 2 years/),
			betaUnknown: hasText(offerItem('Beta'), '? experience'), // Beta is starred
			gammaUnknown: hasText(offerItem('Gamma'), '? experience'),
		};
		const expected = { alfaYears: true, betaUnknown: true, gammaUnknown: false };

		expect(result).toEqual(expected);
	});
});

describe('keyboard shortcuts', () => {
	it('j – first offer, r – reject, s – star the next one', async () => {
		const { user } = await renderOffers();

		await user.keyboard('j');
		await user.keyboard('r');
		await waitFor(() => expect(findOffer('a').status).toBe('rejected'));
		await waitFor(() => expect(hasText(document.body, 'Alfa')).toBe(false));
		await user.keyboard('s'); // the position stays -> now Beta (it was starred -> the star is removed)
		await waitFor(() => expect(findOffer('b').starred).toBe(0));

		const result = { aStatus: findOffer('a').status, bStarred: findOffer('b').starred };
		const expected = { aStatus: 'rejected', bStarred: 0 };

		expect(result).toEqual(expected);
	});

	it('letters typed in the search field are not shortcuts', async () => {
		const { user } = await renderOffers();

		await user.type(screen.getByPlaceholderText(/Search:/), 'jr');

		const result = findOffer('a').status;
		const expected = 'new';

		expect(result).toBe(expected);
	});
});

describe('rules', () => {
	it('"Apply rules" and "Undo" from the notification', async () => {
		Object.assign(findOffer('a'), { contracts: ['b2b'] });
		const { user } = await renderOffers();

		await user.click(screen.getByRole('button', { name: /Apply rules/ }));
		await waitFor(() => expect(findOffer('a').status).toBe('rejected'));
		await user.click(await screen.findByRole('button', { name: 'Undo' }));
		await waitFor(() => expect(findOffer('a').status).toBe('new'));

		const result = findOffer('a').status;
		const expected = 'new';

		expect(result).toBe(expected);
	});
});

describe('export', () => {
	it('CSV and Excel download the list with the current filters', async () => {
		await renderOffers('/offers/active?q=sql', 'Alfa');

		const href = (name: string) => new URL(screen.getByRole('link', { name }).getAttribute('href')!, 'http://x');
		const csv = href('CSV');
		const excel = href('Excel');
		const result = {
			csv: [csv.pathname, csv.searchParams.get('q')],
			sameFilters: csv.search === excel.search,
		};
		const expected = { csv: ['/api/export.csv', 'sql'], sameFilters: true };

		expect(result).toEqual(expected);
	});
});
