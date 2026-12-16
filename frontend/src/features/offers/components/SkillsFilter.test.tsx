// The skills filter: offers asking for at least N of the chosen skills (e.g. 3 of 8).
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import { chooseOption, renderRoute, waitForOffers } from '@/test/render';
import { db } from '@/test/server';

const shownCompanies = () =>
	screen
		.getAllByRole('listitem')
		.filter(li => li.dataset.uid)
		.map(li => within(li).getByRole('heading').nextElementSibling?.textContent ?? '');

async function renderWithSkillOffers() {
	db.offers = [
		makeOffer({ uid: 's3', title: 'Data Engineer', company: 'Three', tags: 'Python, SQL, Docker' }),
		makeOffer({ uid: 's2', title: 'Analyst', company: 'Two', tags: 'SQL, Power BI' }),
		makeOffer({ uid: 's0', title: 'Manager', company: 'None', tags: 'Excel' }),
	];
	const r = renderRoute('/offers/active');
	await waitForOffers('Three');
	return r;
}

describe('skills filter', () => {
	it('"at least 2 of" the chosen skills keeps only the offers asking for two of them, and goes to the URL', async () => {
		const { user, location } = await renderWithSkillOffers();
		const skills = screen.getByRole('group', { name: 'Skills' });

		await user.click(within(skills).getByRole('button', { name: 'SQL' }));
		await user.click(within(skills).getByRole('button', { name: 'Python' }));
		await user.click(within(skills).getByRole('button', { name: 'Power BI' }));
		await chooseOption(user, 'How many of the chosen skills an offer needs', 'at least 2 of 3');
		await waitFor(() => expect(screen.queryByText('None')).toBeNull());

		const result = { shown: shownCompanies(), url: location() };
		const expected = {
			shown: [expect.stringContaining('Three'), expect.stringContaining('Two')],
			url: '/offers/active?skills=SQL%2CPython%2CPower+BI&min_skills=2',
		};

		expect(result).toEqual(expected);
	});

	it('a typed skill becomes a chip and the matching offers show which chosen skills they ask for', async () => {
		const { user } = await renderWithSkillOffers();
		const skills = screen.getByRole('group', { name: 'Skills' });

		await user.type(within(skills).getByRole('textbox', { name: 'Add a skill to the filter' }), 'Excel{Enter}');
		await waitFor(() => expect(screen.queryByText('Three')).toBeNull());

		const result = {
			chipPressed: within(skills).getByRole('button', { name: 'Excel' }).getAttribute('aria-pressed'),
			hits: screen.getByTitle('Chosen skills this offer asks for').textContent?.trim(),
		};
		const expected = { chipPressed: 'true', hits: 'Excel' };

		expect(result).toEqual(expected);
	});
});
