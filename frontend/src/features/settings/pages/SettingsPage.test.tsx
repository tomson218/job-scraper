import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { configKeys } from '@/features/settings/api/keys';
import type { Config } from '@/features/settings/types/config';
import { renderRoute } from '@/test/render';
import { db } from '@/test/server';

async function openSettings() {
	const r = renderRoute('/settings');
	const form = (await screen.findByDisplayValue(/C#\|\.NET/)).closest('form')!; // form loaded from /api/config
	return { ...r, form };
}

const inputValue = (form: HTMLElement, value: string) =>
	(within(form).getByDisplayValue(value) as HTMLInputElement).value;

describe('/settings view', () => {
	it('loads the config into the form (no CV section – that one lives in /cv)', async () => {
		const { form } = await openSettings();

		const result = {
			location: inputValue(form, 'Polska'),
			justjoinChecked: within(form).getByRole('switch', { name: 'justjoin.it' }).getAttribute('aria-checked'),
			cvSection: within(form).queryByText(/CV profiles/),
		};
		const expected = { location: 'Polska', justjoinChecked: 'true', cvSection: null };

		expect(result).toEqual(expected);
	});

	it('save: the TanStack Query config cache has the new settings and CV profiles changed in /cv are not overwritten', async () => {
		const { user, form, client } = await openSettings();
		// meanwhile someone saved CV profiles (the /cv view) – saving settings must not undo that
		db.config = {
			...db.config,
			cv_profiles: [{ id: 'nowy', name: 'Nowy profil', roles: [], skills: [], years: 0, level: 'mid' }],
		};
		const keywords = within(form).getByDisplayValue(/C#\|\.NET/);

		await user.clear(keywords);
		await user.type(keywords, 'SQL{enter}Excel');
		await user.click(within(form).getByRole('switch', { name: 'justjoin.it' }));
		await user.click(within(form).getByRole('switch', { name: /Show the browser window/ }));
		await user.click(within(form).getByRole('button', { name: 'Save' }));
		const toast = await screen.findByText('Settings saved');

		const saved = client.getQueryData<Config>(configKeys.all)!;
		const result = {
			toast: toast.textContent,
			keywords: saved.keywords,
			headless: saved.headless,
			justjoinEnabled: saved.sources.justjoin.enabled,
			cvProfiles: saved.cv_profiles.map(p => p.name),
		};
		const expected = {
			toast: 'Settings saved',
			keywords: ['SQL', 'Excel'],
			headless: false,
			justjoinEnabled: false,
			cvProfiles: ['Nowy profil'],
		};

		expect(result).toEqual(expected);
	});

	it('"Undo changes" restores the form without saving', async () => {
		const { user, form } = await openSettings();
		const location = within(form).getByDisplayValue('Polska');

		await user.clear(location);
		await user.type(location, 'Kraków');
		await user.click(within(form).getByRole('button', { name: /Undo changes/ }));

		const result = { formLocation: inputValue(form, 'Polska'), savedLocation: db.config.location }; // nothing saved
		const expected = { formLocation: 'Polska', savedLocation: 'Polska' };

		expect(result).toEqual(expected);
	});

	it('scrape history and regions from /api/meta', async () => {
		const { form } = await openSettings();

		const result = {
			history: within(form).getByText('Nothing has been fetched yet.').textContent,
			regionChecked: within(form).getByRole('checkbox', { name: 'świętokrzyskie' }).getAttribute('aria-checked'),
		};
		const expected = { history: 'Nothing has been fetched yet.', regionChecked: 'true' };

		expect(result).toEqual(expected);
	});
});
