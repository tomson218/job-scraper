// Offer list view: the "Zdalne" tab, job groups, follow-up, employer link, keyboard shortcuts, rules.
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
	it('the "Zdalne" tab shows only remote offers from Poland', async () => {
		db.offers.push(makeOffer({ uid: 'abroad', company: 'Lizbona', remote: 1, abroad: 1 }));
		await renderOffers('/offers/remote', 'Beta');

		const result = { shown: shownCount(), abroadShown: hasText(document.body, 'Lizbona') };
		const expected = { shown: 1, abroadShown: false };

		expect(result).toEqual(expected);
	});

	it('a group chip filters the list and goes to the URL', async () => {
		db.offers.push(makeOffer({ uid: 'm', title: 'Magazynier', company: 'Hurtownia' }));
		const { user, location } = await renderOffers();
		const groups = screen.getByRole('navigation', { name: 'Grupy stanowisk' });

		await user.click(within(groups).getByRole('button', { name: /Magazyn/ }));
		await waitFor(() => expect(shownCount()).toBe(1));

		const result = { shown: shownCount(), groupOfferShown: hasText(document.body, 'Hurtownia'), url: location() };
		const expected = { shown: 1, groupOfferShown: true, url: '/offers/active?group=Magazyn' };

		expect(result).toEqual(expected);
	});
});

describe('follow-up and employer link', () => {
	it('an offer awaiting a reply: badge, and "Rozmowa" moves it to the new tab', async () => {
		Object.assign(findOffer('a'), { status: 'applied', followup_due: 16 });
		const { user } = await renderOffers('/offers/applied');
		const item = offerItem('Alfa');
		const badgeShown = hasText(item, /16 dni bez odpowiedzi/);

		await user.click(within(item).getByRole('button', { name: /Rozmowa/ }));
		await waitFor(() => expect(findOffer('a').status).toBe('interview'));

		const result = { badgeShown, status: findOffer('a').status };
		const expected = { badgeShown: true, status: 'interview' };

		expect(result).toEqual(expected);
	});

	it('"Wysłałem przypomnienie" saves a note and removes the badge', async () => {
		Object.assign(findOffer('a'), { status: 'applied', followup_due: 20 });
		const { user } = await renderOffers('/offers/applied');

		await user.click(within(offerItem('Alfa')).getByRole('button', { name: /Wysłałem przypomnienie/ }));
		await waitFor(() => expect(hasText(document.body, /dni bez odpowiedzi/)).toBe(false));

		const result = { badgeShown: hasText(document.body, /dni bez odpowiedzi/), note: findOffer('a').note };
		const expected = { badgeShown: false, note: expect.stringContaining('przypomnienie') };

		expect(result).toEqual(expected);
	});

	it('no link: "szukaj u pracodawcy" + adding a link by hand; with a link: "Aplikuj u pracodawcy"', async () => {
		const { user } = await renderOffers();
		const item = offerItem('Alfa');
		const searchHref = within(item)
			.getByRole('link', { name: /szukaj u pracodawcy/ })
			.getAttribute('href');

		await user.click(within(item).getByRole('button', { name: 'dodaj link' }));
		const input = await screen.findByRole('textbox', { name: /Adres oferty/ });
		await user.type(input, 'ftp://zle');
		const saveDisabledForInvalidUrl = screen.getByRole('button', { name: 'Zapisz' }).matches(':disabled');
		await user.clear(input);
		await user.type(input, 'https://kariera.alfa.pl/1');
		await user.click(screen.getByRole('button', { name: 'Zapisz' }));
		await waitFor(() => expect(findOffer('a').company_url).toBe('https://kariera.alfa.pl/1'));
		const applyLink = await within(offerItem('Alfa')).findByRole('link', { name: /Aplikuj u pracodawcy/ });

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

	it('"? doświadczenie" only on starred offers without given years; known years always', async () => {
		Object.assign(findOffer('a'), { req_years: 2 });
		await renderOffers();

		const result = {
			alfaYears: hasText(offerItem('Alfa'), /wymaga 2 lat/),
			betaUnknown: hasText(offerItem('Beta'), '? doświadczenie'), // Beta is starred
			gammaUnknown: hasText(offerItem('Gamma'), '? doświadczenie'),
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

		await user.type(screen.getByPlaceholderText(/Szukaj/), 'jr');

		const result = findOffer('a').status;
		const expected = 'new';

		expect(result).toBe(expected);
	});
});

describe('rules', () => {
	it('"Zastosuj reguły" and "Cofnij" from the notification', async () => {
		Object.assign(findOffer('a'), { contracts: ['b2b'] });
		const { user } = await renderOffers();

		await user.click(screen.getByRole('button', { name: /Zastosuj reguły/ }));
		await waitFor(() => expect(findOffer('a').status).toBe('rejected'));
		await user.click(await screen.findByRole('button', { name: 'Cofnij' }));
		await waitFor(() => expect(findOffer('a').status).toBe('new'));

		const result = findOffer('a').status;
		const expected = 'new';

		expect(result).toBe(expected);
	});
});
