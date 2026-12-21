// Reading the offer list of a rendered app in tests: the offer cards, their order, the tabs, the cached list queries.
import { screen, within } from '@testing-library/react';
import { offerKeys } from '@/features/offers/api/keys';
import { renderRoute, waitForOffers } from '@/test/render';

export const offerItem = (company: string) => screen.getByText(company).closest('li')!;

export const offerItems = () => screen.getAllByRole('listitem').filter(li => li.dataset.uid);

export const shownCompanies = () =>
	offerItems().map(li => within(li).getByRole('heading').nextElementSibling!.textContent!.split('·')[0].trim());

export const tabs = () => screen.getByRole('navigation', { name: 'Offer sections' });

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
