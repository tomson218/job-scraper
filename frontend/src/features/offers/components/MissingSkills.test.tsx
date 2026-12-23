import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MissingSkills } from '@/features/offers/components/MissingSkills';
import type { Fit } from '@/features/offers/types/fit';
import { renderRoute, renderWithProviders } from '@/test/render';
import { db } from '@/test/mockDb';

const fit = (missing: string[]): Fit => ({ score: 50, profile: 'data', profile_name: 'Data', matched: [], missing });

describe('MissingSkills', () => {
	it('shows nothing when the CV has every skill', () => {
		const { container } = renderWithProviders(<MissingSkills fit={fit([])} />);

		const result = container.textContent;
		const expected = '';

		expect(result).toBe(expected);
	});

	it('the market page opens with the CV from the address', async () => {
		renderRoute('/market?cv=data');
		await screen.findByText(/Counted/);

		const result = new URLSearchParams(db.lastMarketParams).get('cv');
		const expected = 'data';

		expect(result).toBe(expected);
	});
});
