// Offer list view: the "Remote" tab, job categories, English, work mode, working time, expired offers.
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import { waitForOffers } from '@/test/render';
import { db } from '@/test/mockDb';
import { offerItem, renderOffers } from '@/test/offerList';

const findOffer = (uid: string) => db.offers.find(o => o.uid === uid)!;

const shownCount = () => screen.getAllByRole('listitem').filter(li => li.dataset.uid).length;

const hasText = (container: HTMLElement, text: string | RegExp) => within(container).queryByText(text) !== null;

describe('tabs and job categories', () => {
	it('the "Remote" tab shows only remote offers from Poland', async () => {
		db.offers.push(makeOffer({ uid: 'abroad', company: 'Lizbona', remote: 1, abroad: 1 }));
		await renderOffers('/offers/remote', 'Beta');

		const result = { shown: shownCount(), abroadShown: hasText(document.body, 'Lizbona') };
		const expected = { shown: 1, abroadShown: false };

		expect(result).toEqual(expected);
	});

	it('a category ticked in the dropdown filters the list, goes to the URL and shows a removable chip', async () => {
		db.offers.push(
			makeOffer({
				uid: 'm',
				title: 'Magazynier',
				company: 'Hurtownia',
				category: 'warehouse',
				subcategory: 'warehouse.worker',
			}),
		);
		const { user, location } = await renderOffers();
		const bar = screen.getByRole('navigation', { name: 'Job categories' });

		await user.click(within(bar).getByRole('combobox', { name: 'Job categories' }));
		await user.click(await screen.findByRole('checkbox', { name: /Warehouse & Logistics/ }));
		await waitFor(() => expect(shownCount()).toBe(1));

		const result = {
			shown: shownCount(),
			categoryOfferShown: hasText(document.body, 'Hurtownia'),
			url: location(),
			chips: within(within(bar).getByRole('list', { name: 'Chosen categories' })).getByText(
				'Warehouse & Logistics',
			).textContent,
		};
		const expected = {
			shown: 1,
			categoryOfferShown: true,
			url: '/offers/active?categories=warehouse',
			chips: 'Warehouse & Logistics',
		};

		expect(result).toEqual(expected);
	});

	it('the category link on an offer lists the related offers', async () => {
		const { user, location } = await renderOffers();

		await user.click(within(offerItem('Gamma')).getByRole('link', { name: /Data & BI › Data Analyst/ }));
		await waitFor(() => expect(shownCount()).toBe(1));

		const result = { url: location(), gammaShown: hasText(document.body, 'Gamma') };
		const expected = { url: '/offers/active?categories=data.analyst', gammaShown: true };

		expect(result).toEqual(expected);
	});

	it('removing the chip shows all offers again', async () => {
		const { user, location } = await renderOffers('/offers/active?categories=backend', 'Beta');
		const bar = screen.getByRole('navigation', { name: 'Job categories' });

		await user.click(within(bar).getByRole('button', { name: 'Remove Backend' }));
		await waitForOffers('Alfa');

		const result = location();
		const expected = '/offers/active';

		expect(result).toBe(expected);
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

describe('expired offers', () => {
	it('an expired offer leaves the Remote tab and is listed on the Expired tab with its label', async () => {
		Object.assign(findOffer('b'), { status: 'expired', alive: 'dead', expired_at: '2026-12-01T10:00:00+00:00' });
		db.offers.push(makeOffer({ uid: 'r2', company: 'Zdalna 2', remote: 1 }));
		await renderOffers('/offers/remote', 'Zdalna 2');
		const remoteTabShowsIt = hasText(document.body, 'Beta');

		await renderOffers('/offers/expired', 'Beta');

		const result = { remoteTabShowsIt, labelled: hasText(offerItem('Beta'), 'EXPIRED') };
		const expected = { remoteTabShowsIt: false, labelled: true };

		expect(result).toEqual(expected);
	});

	it('"Check expired offers" starts the online check of every saved offer', async () => {
		db.lastAliveUids = ['left over'];
		const { user } = await renderOffers();

		await user.click(screen.getByRole('button', { name: 'Check expired offers' }));
		await screen.findByText('Checking which offers have expired…');

		const result = db.lastAliveUids;
		const expected = undefined;

		expect(result).toBe(expected);
	});
});

describe('work mode', () => {
	it('the work mode options sit under their own title and filter the list', async () => {
		const { user, location } = await renderOffers();
		const workMode = screen.getByRole('group', { name: 'Work mode' });
		const options = within(workMode)
			.getAllByRole('button')
			.map(b => b.textContent);

		await user.click(within(workMode).getByRole('button', { name: 'Remote' }));
		await waitFor(() => expect(location()).toBe('/offers/active?remote=1'));

		const result = {
			options,
			pressed: within(workMode).getByRole('button', { name: 'Remote' }).getAttribute('aria-pressed'),
		};
		const expected = { options: ['Remote', 'Hybrid', 'No abroad-only'], pressed: 'true' };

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
