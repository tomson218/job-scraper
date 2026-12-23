// Whole-app tests: changing offers from the list – star, status, note, selection and moving many at once.
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import { api, db } from '@/test/mockDb';
import { server } from '@/test/server';
import { chooseMoreAction, offerItem, shownCompanies, tabs, renderOffers } from '@/test/offerList';

describe('offer actions', () => {
	it('star: PATCH starred=1 and the change is visible at once', async () => {
		const { user } = await renderOffers();
		const star = within(offerItem('Alfa')).getByRole('button', { name: 'Starred' });
		const pressedBefore = star.getAttribute('aria-pressed');

		await user.click(star);
		const pressedAfter = star.getAttribute('aria-pressed'); // at once (optimistic)
		await user.click(within(tabs()).getByRole('link', { name: /Starred/ }));
		await waitFor(() => expect(shownCompanies()).toEqual(['Alfa', 'Beta'])); // saved on the server

		const result = { pressedBefore, pressedAfter, starred: shownCompanies() };
		const expected = { pressedBefore: 'false', pressedAfter: 'true', starred: ['Alfa', 'Beta'] };

		expect(result).toEqual(expected);
	});

	it('rejecting removes the offer from the "To review" tab', async () => {
		const { user } = await renderOffers();

		await user.click(within(offerItem('Alfa')).getByRole('button', { name: 'Reject (not for me)' }));
		await waitFor(() => expect(screen.queryByText('Alfa')).not.toBeInTheDocument());
		const toast = (await screen.findByText('Offer rejected')).textContent;
		await user.click(within(tabs()).getByRole('link', { name: /Rejected/ }));
		await waitFor(() => expect(shownCompanies()).toEqual(['Alfa']));

		const result = { toast, rejected: shownCompanies() };
		const expected = { toast: 'Offer rejected', rejected: ['Alfa'] };

		expect(result).toEqual(expected);
	});

	it('a failed save rolls the change back and shows an error', async () => {
		server.use(http.patch(api('/offers/:uid'), () => HttpResponse.json({ error: 'disk full' }, { status: 500 })));
		const { user } = await renderOffers();

		await user.click(within(offerItem('Alfa')).getByRole('button', { name: 'Reject (not for me)' }));
		const error = (await screen.findByText(/Not saved: disk full/)).textContent;

		const result = { error, offer: screen.getByText('Alfa').textContent };
		const expected = { error: expect.stringMatching(/Not saved: disk full/), offer: 'Alfa' };

		expect(result).toEqual(expected);
	});

	it('note: saved through a dialog', async () => {
		const { user } = await renderOffers();

		await chooseMoreAction(user, 'Note', offerItem('Beta'));
		const dialog = await screen.findByRole('dialog');
		await user.type(within(dialog).getByRole('textbox'), 'rozmowa w piątek');
		await user.click(within(dialog).getByRole('button', { name: 'Save' }));
		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

		const result = (await within(offerItem('Beta')).findByText('rozmowa w piątek')).textContent;
		const expected = 'rozmowa w piątek';

		expect(result).toBe(expected);
	});

	it('Shift+click selects a range; "Move to…" moves the selected offers to the chosen section', async () => {
		const { user } = await renderOffers();
		const boxes = screen.getAllByRole('checkbox', { name: 'Select offer' });

		await user.click(boxes[0]);
		await user.keyboard('{Shift>}');
		await user.click(boxes[2]);
		await user.keyboard('{/Shift}');
		const bar = screen.getByRole('toolbar', { name: 'Actions on selected' });
		const selected = within(bar).getByText(/Selected: 3/).textContent;
		const move = within(bar).getByRole('button', { name: 'Move' }) as HTMLButtonElement;
		const moveDisabledBeforeSection = move.disabled; // pick a section first
		await user.click(within(bar).getByRole('combobox', { name: 'Move to status' }));
		await user.click(await screen.findByRole('option', { name: 'Applied' }));
		await user.click(move);
		const toast = (await screen.findByText('Moved 3 offers to "Applied"')).textContent;
		await waitFor(() => expect(screen.queryByRole('toolbar')).not.toBeInTheDocument());
		await user.click(within(tabs()).getByRole('link', { name: /Applied/ }));
		await waitFor(() => expect(shownCompanies()).toEqual(['Alfa', 'Beta', 'Gamma']));

		const result = { selected, moveDisabledBeforeSection, toast, applied: shownCompanies() };
		const expected = {
			selected: expect.stringMatching(/Selected: 3/),
			moveDisabledBeforeSection: true,
			toast: 'Moved 3 offers to "Applied"',
			applied: ['Alfa', 'Beta', 'Gamma'],
		};

		expect(result).toEqual(expected);
	});

	it('Esc clears the selection', async () => {
		const { user } = await renderOffers();

		await user.click(screen.getAllByRole('checkbox', { name: 'Select offer' })[0]);
		const toolbarBefore = screen.getByRole('toolbar').getAttribute('role');
		await user.keyboard('{Escape}');

		const result = { toolbarBefore, toolbarAfter: screen.queryByRole('toolbar') };
		const expected = { toolbarBefore: 'toolbar', toolbarAfter: null };

		expect(result).toEqual(expected);
	});

	it('"Select all matching" covers offers from all pages; moving many to hidden needs a confirmation', async () => {
		db.offers = Array.from({ length: 160 }, (_, i) =>
			makeOffer({ uid: `u${i}`, company: i === 0 ? 'Alfa' : `Firma ${i}` }),
		);
		const { user } = await renderOffers();
		const summaryBefore = screen.getByText('160 offers · page 1 of 2').textContent;

		await user.click(screen.getByRole('button', { name: /Select all matching the filters \(160\)/ }));
		const bar = await screen.findByRole('toolbar', { name: 'Actions on selected' });
		const selected = within(bar).getByText('Selected: 160 (all matching)').textContent;
		await user.click(within(bar).getByRole('combobox', { name: 'Move to status' }));
		await user.click(await screen.findByRole('option', { name: 'Hidden' }));
		await user.click(within(bar).getByRole('button', { name: 'Move' }));
		const dialogText = (await screen.findByRole('alertdialog')).textContent ?? '';
		const dialog = {
			asksToMove: dialogText.includes('Move 160 offers to "Hidden"?'),
			mentionsOtherPages: dialogText.includes('also on other pages'),
		};
		await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));
		const summaryAfterCancel = screen.getByText('160 offers · page 1 of 2').textContent; // nothing changed
		await user.click(within(bar).getByRole('combobox', { name: 'Move to status' }));
		await user.click(await screen.findByRole('option', { name: 'Hidden' }));
		await user.click(within(bar).getByRole('button', { name: 'Move' }));
		await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Yes' }));
		const toast = (await screen.findByText('Moved 160 offers to "Hidden"')).textContent; // also the 10 offers from page 2
		const emptyList = (await screen.findByText(/All caught up/)).textContent;

		const result = { summaryBefore, selected, dialog, summaryAfterCancel, toast, emptyList };
		const expected = {
			summaryBefore: '160 offers · page 1 of 2',
			selected: 'Selected: 160 (all matching)',
			dialog: { asksToMove: true, mentionsOtherPages: true },
			summaryAfterCancel: '160 offers · page 1 of 2',
			toast: 'Moved 160 offers to "Hidden"',
			emptyList: expect.stringMatching(/All caught up/),
		};

		expect(result).toEqual(expected);
	});

	it('changing filters (another tab) clears the selection', async () => {
		const { user } = await renderOffers();

		await user.click(screen.getByRole('checkbox', { name: 'Select all on this page' }));
		const toolbarBefore = (await screen.findByRole('toolbar')).getAttribute('role');
		await user.click(within(tabs()).getByRole('link', { name: /Starred/ }));
		await waitFor(() => expect(screen.queryByRole('toolbar')).not.toBeInTheDocument());

		const result = { toolbarBefore, toolbarAfter: screen.queryByRole('toolbar') };
		const expected = { toolbarBefore: 'toolbar', toolbarAfter: null };

		expect(result).toEqual(expected);
	});
});
