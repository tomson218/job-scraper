// Offer list view: follow-up, employer link, keyboard shortcuts, rules and export.
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { db } from '@/test/mockDb';
import { chooseMoreAction, offerItem, renderOffers } from '@/test/offerList';

const findOffer = (uid: string) => db.offers.find(o => o.uid === uid)!;

const hasText = (container: HTMLElement, text: string | RegExp) => within(container).queryByText(text) !== null;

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

	it('no link: "Search at employer" + adding a link by hand; with a link: "Apply at employer"', async () => {
		const { user } = await renderOffers();
		const item = offerItem('Alfa');
		const searchHref = within(item)
			.getByRole('link', { name: /Search at employer/ })
			.getAttribute('href');

		await chooseMoreAction(user, 'Link to the employer’s site', item);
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

	it('"j" moves the focus to the offer it highlights, so a screen reader reads it', async () => {
		const { user } = await renderOffers();

		await user.keyboard('j');

		const result = document.activeElement === offerItem('Alfa').querySelector('article');
		const expected = true;
		expect(result).toBe(expected);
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
		const notice = (await screen.findByText(/Rules changed/)).closest('[data-sonner-toast]') as HTMLElement;
		await user.click(within(notice).getByRole('button', { name: 'Undo' }));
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
