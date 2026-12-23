import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { OfferJobBadges } from '@/features/offers/components/OfferJobBadges';
import type { Offer } from '@/features/offers/types/offer';

function renderBadges(over: Partial<Offer>) {
	const { container } = renderWithProviders(
		<ul>
			<OfferJobBadges
				offer={makeOffer({ keywords: '', tags: '', ...over })}
				contractNames={{ uop: 'UoP', b2b: 'B2B' }}
				homeName='Jędrzejów'
			/>
		</ul>,
	);
	return within(container)
		.getAllByRole('listitem')
		.map(li => li.textContent?.trim());
}

describe('OfferJobBadges', () => {
	it('a bare offer shows only the English badge', () => {
		const result = renderBadges({});
		const expected = ['English: not stated'];

		expect(result).toEqual(expected);
	});

	it('shows contracts, working time, level and work mode, with raw keys for unknown values', () => {
		const result = renderBadges({
			contracts: ['uop', 'staz'],
			employment: ['full', 'shift'],
			level: 'junior',
			remote: 1,
			work_mode: 'hybrid',
			abroad: 1,
		});
		const expected = [
			'UoP',
			'staz',
			'Full-time',
			'shift',
			'Junior',
			'Remote',
			'Hybrid',
			'abroad',
			'English: not stated',
		];

		expect(result).toEqual(expected);
	});

	it('shows the commute with where it is measured from', () => {
		renderBadges({ travel_km: 42.4, travel_min: 75, travel_place: 'Kielce' });

		const badge = screen.getByText('42 km · 1 h 15 min');
		const result = badge.getAttribute('title');
		const expected = 'Drive from Jędrzejów to: Kielce';

		expect(result).toBe(expected);
	});

	it('shows the required years of experience', () => {
		const result = renderBadges({ req_years: 2 }).includes('requires 2 years of experience');

		expect(result).toBe(true);
	});

	it('tells the facts as plain text, not badges', () => {
		const { container } = renderWithProviders(
			<ul>
				<OfferJobBadges offer={makeOffer({ contracts: ['uop'] })} contractNames={{ uop: 'UoP' }} homeName='X' />
			</ul>,
		);

		const result = container.querySelector('[data-slot="badge"]');

		expect(result).toBeNull();
	});
});
