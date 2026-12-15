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
		const expected = ['EN no info'];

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
		const expected = ['UoP', 'staz', 'Full-time', 'shift', 'Junior', 'Remote', 'Hybrid', 'abroad', 'EN no info'];

		expect(result).toEqual(expected);
	});

	it('shows the commute with where it is measured from', () => {
		renderBadges({ travel_km: 42.4, travel_min: 75, travel_place: 'Kielce' });

		const badge = screen.getByText('42 km · 1 h 15 min');
		const result = badge.getAttribute('title');
		const expected = 'Drive from Jędrzejów to: Kielce';

		expect(result).toBe(expected);
	});

	it('shows the required years, and "? experience" only for a starred offer that does not state them', () => {
		const result = [
			renderBadges({ req_years: 2 }).includes('requires 2 years of experience'),
			renderBadges({ starred: 1 }).includes('? experience'),
			renderBadges({ starred: 0 }).includes('? experience'),
		];
		const expected = [true, true, false];

		expect(result).toEqual(expected);
	});

	it('warns about a due follow-up, unmet requirements, excluding phrases and an automatic rule', () => {
		const items = renderBadges({
			followup_due: 9,
			req_issues: ['no UoP'],
			content_flags: ['B2B only', 'cold calling'],
			rule_name: 'Tylko B2B',
		});

		const result = {
			followup: items.includes('9 days without a reply'),
			flags: items.includes('in the text: B2B only, cold calling'),
			rule: screen.getByText('Tylko B2B').closest('[title]')?.getAttribute('title'),
			count: items.length,
		};
		const expected = {
			followup: true,
			flags: true,
			rule: 'Changed automatically by the rule "Tylko B2B"',
			count: 5,
		};
		expect(result).toEqual(expected);
	});

	it('lists my phrases, then up to 6 technologies without contract tags or repeated phrases', () => {
		const result = renderBadges({
			keywords: 'SQL, Python',
			tags: 'B2B, sql, Docker, AWS, Git, Linux, Excel, Power BI, Jira',
		}).slice(1);
		const expected = ['SQL', 'Python', 'Docker', 'AWS', 'Git', 'Linux', 'Excel', 'Power BI'];

		expect(result).toEqual(expected);
	});
});
