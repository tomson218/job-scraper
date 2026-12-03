import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { configKeys } from '@/features/settings/api/keys';
import type { Config } from '@/features/settings/types/config';
import { makeConfig } from '@/test/fixtures';
import { renderRoute } from '@/test/render';
import { api, db, server } from '@/test/server';

const pdf = (name = 'Moje CV.pdf') => new File(['%PDF-1.4 python sql docker'], name, { type: 'application/pdf' });
const savedConfig = (client: ReturnType<typeof renderRoute>['client']) => client.getQueryData<Config>(configKeys.all)!;
const inputValue = (container: HTMLElement, value: string) =>
	(within(container).getByDisplayValue(value) as HTMLInputElement).value;

async function openCv() {
	const r = renderRoute('/cv');
	const form = (await screen.findByDisplayValue('Data')).closest('form')!; // profiles loaded from /api/config
	return { ...r, form };
}

describe('/cv view – CV profiles', () => {
	it('saves CV profiles without overwriting settings changed in /settings', async () => {
		const { user, form, client } = await openCv();
		db.config = { ...db.config, keywords: ['Zmienione w ustawieniach'] }; // meanwhile a save in /settings

		await user.click(within(form).getByRole('button', { name: /Dodaj profil/ }));
		const newProfile = inputValue(form, 'CV 2');
		await user.click(within(form).getByRole('button', { name: 'Zapisz' }));
		const toast = await screen.findByText('Zapisano profile CV');

		const result = {
			newProfile,
			toast: toast.textContent,
			profiles: savedConfig(client).cv_profiles.map(p => p.name),
			keywords: savedConfig(client).keywords,
		};
		const expected = {
			newProfile: 'CV 2',
			toast: 'Zapisano profile CV',
			profiles: ['Data', 'CV 2'],
			keywords: ['Zmienione w ustawieniach'],
		};

		expect(result).toEqual(expected);
	});

	it('appends skills from pasted CV text (no duplicates)', async () => {
		const { user, form } = await openCv();

		await user.click(within(form).getByRole('button', { name: /Wyciągnij umiejętności/ }));
		await user.type(within(form).getByPlaceholderText(/Wklej tutaj tekst/), 'Python, SQL, Power BI');
		await user.click(within(form).getByRole('button', { name: /Dopisz znalezione/ }));

		const result = (await screen.findByText('Dopisano: Python, Power BI')).textContent;
		const expected = 'Dopisano: Python, Power BI';

		expect(result).toBe(expected);
	});

	it('limit of 20 profiles', async () => {
		server.use(
			http.get(api('/config'), () =>
				HttpResponse.json(
					makeConfig({
						cv_profiles: Array.from({ length: 19 }, (_, i) => ({
							id: `p${i}`,
							name: i === 0 ? 'Data' : `CV ${i}`,
							roles: [],
							skills: [],
							years: 0,
							level: 'junior' as const,
						})),
					}),
				),
			),
		);
		const { user, form } = await openCv();
		const counterBefore = within(form).getByText('19/20').textContent;
		const add = within(form).getByRole('button', { name: /Dodaj profil/ }) as HTMLButtonElement;

		await user.click(add);

		const result = {
			counterBefore,
			counterAfter: within(form).getByText('20/20').textContent,
			disabled: add.disabled,
		};
		const expected = { counterBefore: '19/20', counterAfter: '20/20', disabled: true };

		expect(result).toEqual(expected);
	});

	it('"Cofnij zmiany" restores the profiles without saving', async () => {
		const { user, form } = await openCv();

		await user.click(within(form).getByRole('button', { name: /Dodaj profil/ }));
		await user.click(within(form).getByRole('button', { name: /Cofnij zmiany/ }));

		const result = {
			newProfile: within(form).queryByDisplayValue('CV 2'),
			savedProfiles: db.config.cv_profiles.length, // nothing saved
		};
		const expected = { newProfile: null, savedProfiles: 1 };

		expect(result).toEqual(expected);
	});
});

describe('/cv view – CV files', () => {
	it('uploading a file to a profile: sends the file, shows it and appends the recognised skills', async () => {
		const { user, form, client } = await openCv();

		await user.upload(within(form).getByLabelText('Plik CV dla profilu Data'), pdf());
		const shown = {
			fileName: (await within(form).findByText('Moje CV.pdf')).textContent,
			downloadHref: within(form).getByRole('link', { name: 'Pobierz Moje CV.pdf' }).getAttribute('href'),
			skills: inputValue(form, 'SQL Python Docker'), // SQL was already there
		};
		await user.click(within(form).getByRole('button', { name: 'Zapisz' }));
		await waitFor(() => expect(savedConfig(client).cv_profiles[0].skills).toEqual(['SQL', 'Python', 'Docker']));

		const result = {
			shown,
			savedSkills: savedConfig(client).cv_profiles[0].skills,
			savedFile: savedConfig(client).cv_profiles[0].file?.name,
		};
		const expected = {
			shown: { fileName: 'Moje CV.pdf', downloadHref: '/api/cv/cv1/file', skills: 'SQL\nPython\nDocker' },
			savedSkills: ['SQL', 'Python', 'Docker'],
			savedFile: 'Moje CV.pdf',
		};

		expect(result).toEqual(expected);
	});

	it('"Dodaj CV z pliku" creates a new profile named after the file', async () => {
		const { user, form } = await openCv();

		await user.upload(within(form).getByLabelText('Dodaj CV z pliku'), pdf('Frontend Developer.docx'));
		const name = ((await within(form).findByDisplayValue('Frontend Developer')) as HTMLInputElement).value;
		const profile = within(form).getByRole('group', { name: /Profil CV 2: Frontend Developer/ });

		const result = {
			name,
			fileName: within(profile).getByText('Frontend Developer.docx').textContent,
			skills: inputValue(profile, 'Python SQL Docker'),
		};
		const expected = {
			name: 'Frontend Developer',
			fileName: 'Frontend Developer.docx',
			skills: 'Python\nSQL\nDocker',
		};

		expect(result).toEqual(expected);
	});

	it('wrong file type -> error, profile unchanged', async () => {
		const { form } = await openCv();
		const input = within(form).getByLabelText('Plik CV dla profilu Data') as HTMLInputElement;

		// skip the browser `accept` filter to check the server-side validation
		await userEvent.setup({ applyAccept: false }).upload(input, new File(['MZ'], 'virus.exe'));
		const error = await screen.findByText(/Nie wgrano pliku: nieobsługiwany typ pliku/);

		const result = { error: error.textContent, file: within(form).queryByText('virus.exe') };
		const expected = { error: expect.stringMatching(/Nie wgrano pliku: nieobsługiwany typ pliku/), file: null };

		expect(result).toEqual(expected);
	});

	it('deleting a file', async () => {
		db.cvFiles.cv1 = { name: 'stare.pdf', size: 2048, uploaded: '2026-11-01T00:00:00Z' };
		const { user, form, client } = await openCv();
		const fileBefore = within(form).getByText('stare.pdf').textContent;

		await user.click(within(form).getByRole('button', { name: 'Usuń plik stare.pdf' }));
		await waitFor(() => expect(within(form).queryByText('stare.pdf')).not.toBeInTheDocument());
		await waitFor(() => expect(savedConfig(client)).toBeDefined());

		const result = { fileBefore, noFile: within(form).getByText(/Brak pliku/).textContent };
		const expected = { fileBefore: 'stare.pdf', noFile: expect.stringMatching(/Brak pliku/) };

		expect(result).toEqual(expected);
	});
});
