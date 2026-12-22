// Reading the offer list of a rendered app in tests: the offer cards, their order, the tabs, the cached list queries.
import { screen, within } from '@testing-library/react';
import type { UserEvent } from '@testing-library/user-event';
import { offerKeys } from '@/features/offers/api/keys';
import { renderRoute, waitForOffers } from '@/test/render';

export const offerItem = (company: string) => screen.getByText(company).closest('li')!;

export const offerItems = () => screen.getAllByRole('listitem').filter(li => li.dataset.uid);

export const shownCompanies = () =>
	offerItems().map(li => within(li).getByRole('heading').nextElementSibling!.textContent!.split('·')[0].trim());

export const tabs = () => screen.getByRole('navigation', { name: 'Offer status' });

/** Offer list query params kept in the TanStack Query cache (key = API URL params). */
export const cachedListParams = (client: ReturnType<typeof renderRoute>['client']) =>
	client
		.getQueryCache()
		.findAll({ queryKey: offerKeys.lists() })
		.map(q => new URLSearchParams(String(q.queryKey[2])));

export async function renderOffers(path = '/offers/active', firstCompany = 'Alfa') {
	const r = renderRoute(path);
	await waitForOffers(firstCompany);
	return r;
}

/** Opens "More actions" of an offer card (or the only card) and returns the open menu. */
export async function openMoreActions(user: UserEvent, item: HTMLElement = document.body) {
	await user.click(within(item).getByRole('button', { name: 'More actions' }));
	return screen.findByRole('menu');
}

/** Opens "More actions" of an offer card (or the only card) and picks one of its items. */
export async function chooseMoreAction(user: UserEvent, name: string | RegExp, item: HTMLElement = document.body) {
	const menu = await openMoreActions(user, item);
	await user.click(within(menu).getByRole('menuitem', { name }));
}
