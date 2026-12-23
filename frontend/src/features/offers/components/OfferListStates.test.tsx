import { screen, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { api } from '@/test/mockDb';
import { offerItem, renderOffers } from '@/test/offerList';
import { renderRoute, waitForOffers } from '@/test/render';
import { server } from '@/test/server';

describe('offer list states', () => {
	it('nothing matching the filters offers its own "Clear filters", which brings the offers back', async () => {
		const { user, location } = renderRoute('/offers/active?q=zzzzzz');
		const heading = await screen.findByRole('heading', { name: 'No offers match' });
		const title = heading.textContent;

		await user.click(within(heading.closest('section')!).getByRole('button', { name: 'Clear filters' }));
		await waitForOffers('Alfa');

		const result = { title, location: location() };
		const expected = { title: 'No offers match', location: '/offers/active' };
		expect(result).toEqual(expected);
	});

	it('a failed load says what happened, and "Try again" loads the list', async () => {
		server.use(http.get(api('/offers'), () => HttpResponse.json({ error: 'database is locked' }, { status: 500 })));
		const { user } = renderRoute('/offers/active');
		const title = (await screen.findByRole('heading', { name: 'Could not load the offers' })).textContent;

		server.resetHandlers(); // the backend is back
		await user.click(screen.getByRole('button', { name: 'Try again' }));
		await waitForOffers('Alfa');

		const result = title;
		const expected = 'Could not load the offers';
		expect(result).toBe(expected);
	});

	it('the NEW badge is left out on the "New" tab, where every offer is new', async () => {
		const active = await renderOffers('/offers/active');
		const onActive = within(offerItem('Alfa')).queryByText('NEW') !== null;
		active.unmount();
		await renderOffers('/offers/fresh');
		const onFresh = within(offerItem('Alfa')).queryByText('NEW') !== null;

		const result = { onActive, onFresh };
		const expected = { onActive: true, onFresh: false };
		expect(result).toEqual(expected);
	});
});
