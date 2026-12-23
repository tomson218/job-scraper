// The CV match badge: shown on every offer – without a chosen CV it is the best of your profiles.
import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute, waitForOffers } from '@/test/render';

describe('CV match on every offer', () => {
	it('without a chosen CV the badge shows the best profile and its tooltip lists the missing skills', async () => {
		const { user } = renderRoute('/offers/active');
		await waitForOffers('Gamma');

		await user.hover(screen.getByRole('button', { name: 'CV match: 82% (Data). Show details' }));
		const tooltip = await screen.findByRole('tooltip');

		const result = {
			missing: within(tooltip).getByText('✗ missing').nextElementSibling?.textContent,
			matched: within(tooltip).getByText('✓ you have').nextElementSibling?.textContent,
		};
		const expected = { missing: 'Power BI', matched: 'SQL, Python' };

		expect(result).toEqual(expected);
	});

	it('an offer with no CV profiles ranked shows no badge', async () => {
		renderRoute('/offers/active');
		await waitForOffers('Alfa');

		const result = screen.queryAllByRole('button', { name: /^CV match:/ }).length;
		const expected = 1; // only "Gamma" has a ranking in the mock

		expect(result).toBe(expected);
	});
});
