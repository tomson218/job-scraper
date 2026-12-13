import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { RequirementsBadge } from '@/features/offers/components/RequirementsBadge';
import { makeOffer } from '@/test/fixtures';
import { renderRoute, renderWithProviders, waitForOffers } from '@/test/render';
import { db } from '@/test/server';

describe('RequirementsBadge', () => {
	it('shows a single broken requirement as the label', () => {
		renderWithProviders(<RequirementsBadge issues={['contract: B2B – not accepted']} />);

		const result = screen.getByText(/contract: B2B/).textContent?.trim();
		const expected = 'contract: B2B – not accepted';

		expect(result).toBe(expected);
	});

	it('summarises several broken requirements and lists them in the tooltip', () => {
		renderWithProviders(<RequirementsBadge issues={['contract: B2B – not accepted', 'commute: 120 km > 80 km']} />);
		const badge = screen.getByText(/breaks 2 requirements/);

		const result = badge.getAttribute('title');
		const expected = 'Breaks your requirements:\n• contract: B2B – not accepted\n• commute: 120 km > 80 km';

		expect(result).toBe(expected);
	});

	it('appears only on offers that break a requirement in the list', async () => {
		db.offers = [
			makeOffer({ company: 'Alfa', req_issues: ['work mode: on-site – not accepted'] }),
			makeOffer({ company: 'Beta', req_issues: [] }),
		];
		renderRoute('/offers/all');
		await waitForOffers('Alfa');
		const item = (company: string) => screen.getByText(company).closest('li')!;

		const result = {
			alfa: within(item('Alfa')).queryByText(/work mode: on-site/) !== null,
			beta: within(item('Beta')).queryByText(/not accepted/) !== null,
		};
		const expected = { alfa: true, beta: false };

		expect(result).toEqual(expected);
	});
});
