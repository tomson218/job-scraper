import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import { renderRoute, waitForOffers } from '@/test/render';
import { db } from '@/test/server';

const views = () => screen.getByRole('navigation', { name: 'Saved views' });

describe('SavedViews', () => {
	it('saves the current filters under a name and shows them as a link', async () => {
		db.offers = [makeOffer({ company: 'Alfa', title: 'SQL Analyst' })];
		const { user } = renderRoute('/offers/active?q=sql');
		await waitForOffers('Alfa');

		await waitFor(() => expect(within(views()).getByRole('button', { name: 'Save view' })).toBeEnabled());
		await user.click(within(views()).getByRole('button', { name: 'Save view' }));
		await user.type(screen.getByRole('textbox', { name: 'View name' }), 'My SQL{Enter}');
		const link = await screen.findByRole('link', { name: 'My SQL' });

		const result = { href: link.getAttribute('href'), stored: db.config.saved_views };
		const expected = {
			href: '/offers/active?q=sql',
			stored: [{ name: 'My SQL', path: '/offers/active?q=sql' }],
		};

		expect(result).toEqual(expected);
	});
});
