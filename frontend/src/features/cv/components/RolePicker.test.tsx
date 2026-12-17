// Job titles of a CV profile: chips of the chosen titles + a searchable dropdown to tick more or add a new one.
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '@/test/render';
import { db } from '@/test/server';

async function openCv() {
	db.config = { ...db.config, keywords: ['Data Analyst|Analityk danych', 'SQL'] };
	const r = renderRoute('/cv');
	const form = (await screen.findByDisplayValue('Data')).closest('form')!;
	const titles = within(form).getByRole('group', { name: /Job titles/ });
	return { ...r, form, titles };
}

/** Opens the dropdown of the profile and waits for the offered titles. */
async function openDropdown(user: Awaited<ReturnType<typeof openCv>>['user'], titles: HTMLElement) {
	await user.click(within(titles).getByRole('combobox', { name: 'Choose job titles…' }));
	const list = await screen.findByRole('list', { name: 'Job titles to choose from' });
	await within(list).findByRole('checkbox', { name: 'Data Analyst' });
	return list;
}

const chipNames = (titles: HTMLElement) =>
	within(within(titles).getByRole('list', { name: 'Chosen job titles' }))
		.getAllByRole('listitem')
		.map(li => li.textContent);

describe('CV profile job titles', () => {
	it('the chosen titles are chips; the dropdown offers the search phrases with the chosen ones ticked', async () => {
		const { user, titles } = await openCv();

		const list = await openDropdown(user, titles);

		const result = {
			chips: chipNames(titles),
			offered: within(list)
				.getAllByRole('checkbox')
				.map(box => box.getAttribute('aria-checked')),
		};
		const expected = { chips: ['Data Engineer'], offered: ['false', 'false', 'true'] };

		expect(result).toEqual(expected);
	});

	it('searching narrows the list and the searched text can be added as a new title', async () => {
		const { user, titles } = await openCv();
		const list = await openDropdown(user, titles);
		const search = screen.getByRole('textbox', { name: 'Search job titles' });

		await user.type(search, 'analyst');
		const shown = within(list).getAllByRole('checkbox').length;
		await user.clear(search);
		await user.type(search, '  Data   Steward ');
		await user.click(screen.getByRole('button', { name: 'Add "Data Steward"' }));

		const result = { shown, chips: chipNames(titles) };
		const expected = { shown: 1, chips: ['Data Engineer', 'Data Steward'] };

		expect(result).toEqual(expected);
	});

	it('ticked, removed and typed titles are saved; a title typed in another case is not added twice', async () => {
		const { user, form, titles } = await openCv();
		const list = await openDropdown(user, titles);
		const search = screen.getByRole('textbox', { name: 'Search job titles' });

		await user.click(within(list).getByRole('checkbox', { name: 'Data Analyst' }));
		await user.type(search, 'Data Steward{Enter}');
		await user.type(search, 'data steward');
		const canAddRepeat = !!screen.queryByRole('button', { name: /^Add "/ });
		await user.keyboard('{Escape}');
		await user.click(within(titles).getByRole('button', { name: 'Remove Data Engineer' }));
		await user.click(within(form).getByRole('button', { name: 'Save' }));
		await waitFor(() => expect(db.config.cv_profiles[0].roles).toContain('Data Steward'));

		const result = { canAddRepeat, saved: db.config.cv_profiles[0].roles };
		const expected = { canAddRepeat: false, saved: ['Data Analyst', 'Data Steward'] };

		expect(result).toEqual(expected);
	});
});
