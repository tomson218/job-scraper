import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { OfferSkills } from '@/features/offers/components/OfferSkills';

describe('OfferSkills', () => {
	it('lists my phrases, then up to 6 technologies without contract tags or repeated phrases', () => {
		renderWithProviders(
			<OfferSkills
				offer={makeOffer({
					keywords: 'SQL, Python',
					tags: 'B2B, sql, Docker, AWS, Git, Linux, Excel, Power BI, Jira',
				})}
			/>,
		);

		const result = within(screen.getByRole('list', { name: 'Technologies' }))
			.getAllByRole('listitem')
			.map(li => li.textContent);
		const expected = ['SQL', 'Python', 'Docker', 'AWS', 'Git', 'Linux', 'Excel', 'Power BI'];

		expect(result).toEqual(expected);
	});

	it('shows nothing when the offer names no technology', () => {
		renderWithProviders(<OfferSkills offer={makeOffer({ keywords: '', tags: 'B2B' })} />);

		const result = screen.queryByRole('list', { name: 'Technologies' });

		expect(result).toBeNull();
	});
});
