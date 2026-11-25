import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeRequirements } from '@/test/fixtures';
import { renderRoute } from '@/test/render';
import { db } from '@/test/server';

async function openRequirements() {
	const r = renderRoute('/requirements');
	const form = (await screen.findByLabelText(/Minimum na UoP/)).closest('form')!;
	return { ...r, form };
}

describe('/requirements view – my job requirements', () => {
	it('saves only the requirements, converting numbers and lists, without touching other settings', async () => {
		const { user, form } = await openRequirements();
		db.config = { ...db.config, keywords: ['Zmienione w ustawieniach'] }; // meanwhile a save in /settings

		await user.type(within(form).getByLabelText(/Minimum na UoP/), '8 500');
		await user.click(within(form).getByLabelText('UoP'));
		await user.click(within(form).getByLabelText('Zdalnie'));
		await user.type(within(form).getByLabelText(/Technologie, których unikam/), 'PHP, WordPress');
		await user.type(within(form).getByLabelText('Notatki dla agenta AI'), 'Bez nocnych zmian');
		await user.click(within(form).getByRole('button', { name: 'Zapisz' }));
		await screen.findByText('Zapisano wymagania');

		const result = { requirements: db.config.requirements, keywords: db.config.keywords };
		const expected = {
			requirements: makeRequirements({
				min_salary_uop: 8500,
				contracts: ['uop'],
				work_modes: ['remote'],
				avoid_skills: ['PHP', 'WordPress'],
				notes: 'Bez nocnych zmian',
			}),
			keywords: ['Zmienione w ustawieniach'],
		};

		expect(result).toEqual(expected);
	});

	it('shows the saved requirements and "Cofnij zmiany" restores them', async () => {
		db.config = { ...db.config, requirements: makeRequirements({ max_km: 60, languages: 'angielski B2' }) };
		const { user, form } = await openRequirements();
		const km = within(form).getByLabelText(/Dojazd maks/) as HTMLInputElement;

		await user.clear(km);
		await user.type(km, '200');
		await user.click(within(form).getByRole('button', { name: /Cofnij zmiany/ }));

		const result = {
			km: km.value,
			languages: (within(form).getByLabelText('Języki') as HTMLInputElement).value,
		};
		const expected = { km: '60', languages: 'angielski B2' };

		expect(result).toEqual(expected);
	});

	it('links to the Markdown file the AI agent reads', async () => {
		await openRequirements();

		const result = screen.getByRole('link', { name: 'requirements.md' }).getAttribute('href');
		const expected = '/api/requirements.md';

		expect(result).toBe(expected);
	});
});
