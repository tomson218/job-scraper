// Settings → Search: roles (searched in English and Polish) and skills picked from lists, saved with the settings.
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '@/test/render';
import { db } from '@/test/mockDb';

async function openSettings() {
	const r = renderRoute('/settings');
	const form = (await screen.findByDisplayValue(/C#\|\.NET/)).closest('form')!;
	return { ...r, form };
}

describe('Settings → Search: roles and skills to search for', () => {
	it('a picked role shows the English and Polish titles it searches for and is saved as its key', async () => {
		const { user, form } = await openSettings();

		await user.click(within(form).getByRole('combobox', { name: 'Roles to search for' }));
		await user.click(await screen.findByRole('checkbox', { name: /Data Analyst/ }));
		await user.keyboard('{Escape}');
		await user.click(within(form).getByRole('button', { name: 'Save' }));
		await waitFor(() => expect(db.config.search_roles).toEqual(['data.analyst']));

		const result = {
			hint: within(form).getByText(/Searched in English and Polish/).textContent,
			chip: within(within(form).getByRole('list', { name: 'Chosen roles' })).getByText('Data & BI › Data Analyst')
				.textContent,
			saved: db.config.search_roles,
		};
		const expected = {
			hint: 'Searched in English and Polish: Data Analyst, Analityk danych, Analityczka danych',
			chip: 'Data & BI › Data Analyst',
			saved: ['data.analyst'],
		};

		expect(result).toEqual(expected);
	});

	it('a skill is chosen from the dictionary, saved, and removed with its chip', async () => {
		db.config = { ...db.config, search_skills: ['SQL'] };
		const { user, form } = await openSettings();

		await user.click(within(form).getByRole('combobox', { name: 'Add a skill to search for' }));
		await user.click(await screen.findByRole('option', { name: 'React' }));
		await user.click(within(form).getByRole('button', { name: 'Remove SQL' }));
		await user.click(within(form).getByRole('button', { name: 'Save' }));
		await waitFor(() => expect(db.config.search_skills).toEqual(['React']));

		const result = db.config.search_skills;
		const expected = ['React'];

		expect(result).toEqual(expected);
	});
});
