// "My sections": making a section, adding the selected offers, opening, renaming and deleting it.
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute, waitForOffers } from '@/test/render';
import { db } from '@/test/server';

const offerItem = (company: string) => screen.getByText(company).closest('li')!;
const sectionsNav = () => screen.getByRole('navigation', { name: 'My sections' });

async function renderWithSection(uids: string[] = []) {
	db.sections = [{ id: 7, name: 'To ask about', created_at: '2026-12-16T10:00:00+00:00' }];
	db.sectionItems = { 7: uids };
	const r = renderRoute('/offers/active');
	await waitForOffers('Alfa');
	return r;
}

describe('my sections', () => {
	it('the selected offers go into a new named section', async () => {
		const { user } = renderRoute('/offers/active');
		await waitForOffers('Alfa');

		await user.click(within(offerItem('Alfa')).getByRole('checkbox', { name: 'Select offer' }));
		await user.click(within(offerItem('Gamma')).getByRole('checkbox', { name: 'Select offer' }));
		await user.click(screen.getByRole('combobox', { name: 'Add to section' }));
		await user.click(await screen.findByRole('option', { name: '+ New section…' }));
		await user.type(screen.getByRole('textbox', { name: 'Section name' }), 'Remote shortlist');
		await user.click(screen.getByRole('button', { name: 'Save' }));
		await screen.findByText('Added 2 offers to "Remote shortlist"');

		const result = {
			sections: db.sections.map(s => s.name),
			items: db.sectionItems[db.sections[0].id],
			chip: (await within(sectionsNav()).findByRole('button', { name: /Remote shortlist/ })).textContent,
		};
		const expected = { sections: ['Remote shortlist'], items: ['a', 'c'], chip: 'Remote shortlist2' };

		expect(result).toEqual(expected);
	});

	it('selected offers are added to an existing section and the card shows it', async () => {
		const { user } = await renderWithSection();

		await user.click(within(offerItem('Beta')).getByRole('checkbox', { name: 'Select offer' }));
		await user.click(screen.getByRole('combobox', { name: 'Add to section' }));
		await user.click(await screen.findByRole('option', { name: 'To ask about' }));
		await screen.findByText('Added 1 offer to the section');

		const result = {
			items: db.sectionItems[7],
			badge: (await within(offerItem('Beta')).findByTitle('In your section')).textContent?.trim(),
		};
		const expected = { items: ['b'], badge: 'To ask about' };

		expect(result).toEqual(expected);
	});

	it('opening a section shows all its offers (the "All" tab) and offers can be taken out of it', async () => {
		db.offers[2] = { ...db.offers[2], status: 'rejected' };
		const { user, location } = await renderWithSection(['a', 'c']);

		await user.click(within(sectionsNav()).getByRole('button', { name: /To ask about/ }));
		await waitFor(() => expect(screen.queryByText('Beta')).toBeNull());
		const url = location();
		await user.click(within(offerItem('Alfa')).getByRole('checkbox', { name: 'Select offer' }));
		await user.click(screen.getByRole('button', { name: 'Remove from section' }));
		await waitFor(() => expect(screen.queryByText('Alfa')).toBeNull());

		const result = { url, items: db.sectionItems[7], rejectedShown: !!screen.queryByText('Gamma') };
		const expected = { url: '/offers/all?section=7', items: ['c'], rejectedShown: true };

		expect(result).toEqual(expected);
	});

	it('a section is renamed and deleted without touching its offers', async () => {
		const { user, location } = await renderWithSection(['b']);
		await user.click(within(sectionsNav()).getByRole('button', { name: /To ask about/ }));
		await screen.findByRole('button', { name: 'Rename the section "To ask about"' });

		await user.click(screen.getByRole('button', { name: 'Rename the section "To ask about"' }));
		const field = screen.getByRole('textbox', { name: 'Section name' });
		await user.clear(field);
		await user.type(field, 'Call back');
		await user.click(screen.getByRole('button', { name: 'Save' }));
		await user.click(await screen.findByRole('button', { name: 'Delete the section "Call back"' }));
		await user.click(await screen.findByRole('button', { name: 'Yes' }));
		await screen.findByText('Section "Call back" deleted');

		const result = { sections: db.sections, starredStays: db.offers[1].starred, url: location() };
		const expected = { sections: [], starredStays: 1, url: '/offers/all' };

		expect(result).toEqual(expected);
	});
});
