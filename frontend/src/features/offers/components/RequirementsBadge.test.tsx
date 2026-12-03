import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RequirementsBadge } from '@/features/offers/components/RequirementsBadge';
import { makeOffer } from '@/test/fixtures';
import { renderRoute, renderWithProviders, waitForOffers } from '@/test/render';
import { db } from '@/test/server';

describe('RequirementsBadge', () => {
	it('shows a single broken requirement as the label', () => {
		renderWithProviders(<RequirementsBadge issues={['umowa: B2B – nie akceptujesz']} />);

		const result = screen.getByText(/umowa: B2B/).textContent?.trim();
		const expected = 'umowa: B2B – nie akceptujesz';

		expect(result).toBe(expected);
	});

	it('summarises several broken requirements and lists them in the tooltip', () => {
		renderWithProviders(<RequirementsBadge issues={['umowa: B2B – nie akceptujesz', 'dojazd: 120 km > 80 km']} />);
		const badge = screen.getByText(/nie spełnia 2 wymagań/);

		const result = badge.getAttribute('title');
		const expected = 'Nie spełnia Twoich wymagań:\n• umowa: B2B – nie akceptujesz\n• dojazd: 120 km > 80 km';

		expect(result).toBe(expected);
	});

	it('appears only on offers that break a requirement in the list', async () => {
		db.offers = [
			makeOffer({ company: 'Alfa', req_issues: ['tryb pracy: stacjonarnie – nie akceptujesz'] }),
			makeOffer({ company: 'Beta', req_issues: [] }),
		];
		renderRoute('/offers/all');
		await waitForOffers('Alfa');
		const item = (company: string) => screen.getByText(company).closest('li')!;

		const result = {
			alfa: within(item('Alfa')).queryByText(/tryb pracy: stacjonarnie/) !== null,
			beta: within(item('Beta')).queryByText(/nie akceptujesz/) !== null,
		};
		const expected = { alfa: true, beta: false };

		expect(result).toEqual(expected);
	});
});
