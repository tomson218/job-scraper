import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '@/test/render';
import { db } from '@/test/server';

const languageGroup = () => screen.findByRole('group', { name: /Panel language|Język panelu/ });

describe('Panel language', () => {
	it('starts in English', async () => {
		renderRoute('/settings');

		const result = (await screen.findByRole('navigation', { name: 'Views' })).textContent;
		const expected = ' Offers My CVs Requirements Market Statistics Settings';

		expect(result).toBe(expected);
	});

	it('the header PL button shows the panel in Polish and saves the choice to the account', async () => {
		const { user } = renderRoute('/settings');

		await user.click(within(await languageGroup()).getByRole('button', { name: 'PL' }));
		const nav = await screen.findByRole('navigation', { name: 'Widoki' });

		const result = {
			nav: nav.textContent,
			saved: db.config.ui_language,
			lang: document.documentElement.lang,
			stored: localStorage.getItem('jobs.language'),
			pressed: within(await languageGroup())
				.getByRole('button', { name: 'PL' })
				.getAttribute('aria-pressed'),
		};
		const expected = {
			nav: ' Oferty Moje CV Wymagania Rynek Statystyki Ustawienia',
			saved: 'pl',
			lang: 'pl',
			stored: 'pl',
			pressed: 'true',
		};

		expect(result).toEqual(expected);
	});

	it('the language saved to the account wins over the one kept in the browser', async () => {
		db.config = { ...db.config, ui_language: 'pl' };
		renderRoute('/settings');

		const result = (await screen.findByRole('heading', { name: 'Oferty pracy' })).tagName;
		const expected = 'H1';

		expect(result).toBe(expected);
	});

	it('the offer list is shown in Polish, with Polish plural forms', async () => {
		db.config = { ...db.config, ui_language: 'pl' };
		renderRoute('/offers/active');

		const tab = await screen.findByRole('link', { name: /Do przejrzenia/ });
		const count = await screen.findByText(/^\d+ ofert[ay]?$/);

		const result = { tab: tab.tagName, count: count.tagName };
		const expected = { tab: 'A', count: 'OUTPUT' };

		expect(result).toEqual(expected);
	});

	it('Settings → Account switches the language back to English', async () => {
		db.config = { ...db.config, ui_language: 'pl' };
		const { user } = renderRoute('/settings');
		await screen.findByRole('heading', { name: 'Konto' });

		await user.click(screen.getByRole('combobox', { name: 'Język panelu' }));
		await user.click(await screen.findByRole('option', { name: 'English' }));
		await screen.findByRole('heading', { name: 'Account' });

		const result = { saved: db.config.ui_language, lang: document.documentElement.lang };
		const expected = { saved: 'en', lang: 'en' };

		expect(result).toEqual(expected);
	});
});
