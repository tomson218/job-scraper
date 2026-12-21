import { screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeCvDetails } from '@/test/settingsFixtures';
import { renderRoute, waitForOffers } from '@/test/render';
import { db } from '@/test/mockDb';

const offerItem = (company: string) => screen.getByText(company).closest('li[data-uid]') as HTMLElement;

async function openTailoring() {
	const r = renderRoute('/offers/interesting');
	await waitForOffers('Gamma');
	await r.user.click(within(offerItem('Gamma')).getByRole('button', { name: /^Apply with the best CV/ }));
	await r.user.click(await screen.findByRole('button', { name: 'Tailor CV Data for this offer' }));
	const dialog = await screen.findByRole('dialog');
	await within(dialog).findByText('Python');
	return { ...r, dialog };
}

describe('TailorCvDialog – a CV made for one offer', () => {
	const downloads: string[] = [];

	beforeEach(() => {
		downloads.length = 0;
		URL.createObjectURL = vi.fn(() => 'blob:cv');
		URL.revokeObjectURL = vi.fn();
		vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
			downloads.push(this.download);
		});
	});

	afterEach(() => vi.restoreAllMocks());

	it('without personal details it points to My CVs and makes no file', async () => {
		const { dialog } = await openTailoring();

		const result = {
			alert: within(dialog).getByRole('alert').textContent,
			canDownload: !within(dialog)
				.getByRole('button', { name: /Download CV/ })
				.hasAttribute('disabled'),
		};
		const expected = {
			alert: 'Fill in your full name, e-mail, experience in My CVs → Details for generated CVs first.',
			canDownload: false,
		};

		expect(result).toEqual(expected);
	});

	it('downloads the CV with the ticked skills and can add them to the profile', async () => {
		db.config = {
			...db.config,
			cv_details: makeCvDetails({ full_name: 'Jan Kowalski', email: 'jan@example.com', experience: 'Analyst' }),
		};
		const { user, dialog } = await openTailoring();
		const savesBeforeTicking = within(dialog).queryByRole('checkbox', { name: /Also add the ticked skills/ });

		await user.click(within(dialog).getByRole('checkbox', { name: 'Power BI' }));
		await user.click(within(dialog).getByRole('checkbox', { name: /Also add the ticked skills/ }));
		await user.click(within(dialog).getByRole('button', { name: /Download CV/ }));
		await screen.findByText('CV saved: CV Jan Kowalski - Alfa.docx');

		const result = {
			savesBeforeTicking,
			matched: within(dialog).getByRole('region', { name: 'Your skills this offer asks for' }).textContent,
			sent: db.lastTailorRequest,
			downloads,
			profileSkills: db.config.cv_profiles[0].skills,
			dialogOpen: screen.queryByRole('dialog') !== null,
		};
		const expected = {
			savesBeforeTicking: null,
			matched: 'Your skills this offer asks for, listed firstSQL',
			sent: { profile: 'cv1', skills: ['Power BI'], save_skills: true },
			downloads: ['CV Jan Kowalski - Alfa.docx'],
			profileSkills: ['SQL', 'Power BI'],
			dialogOpen: false,
		};

		expect(result).toEqual(expected);
	});
});
