import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import { renderRoute, waitForOffers } from '@/test/render';
import { db } from '@/test/mockDb';

const offerItem = (company: string) => screen.getByText(company).closest('li[data-uid]') as HTMLElement;
const pick = (company: string) => within(offerItem(company)).getByRole('checkbox', { name: 'Select offer' });
const bar = () => screen.getByRole('toolbar', { name: 'Actions on selected' });

describe('BulkNoteDialog – a note for many offers at once', () => {
	it('adds the text after the existing note instead of replacing it', async () => {
		db.offers = [
			makeOffer({ uid: 'a', company: 'Alfa', note: 'kontakt: Anna' }),
			makeOffer({ uid: 'b', company: 'Beta', note: '' }),
			makeOffer({ uid: 'c', company: 'Gamma', note: '' }),
		];
		const { user } = renderRoute('/offers/active');
		await waitForOffers('Alfa');

		await user.click(pick('Alfa'));
		await user.click(pick('Beta'));
		await user.click(within(bar()).getByRole('button', { name: /Add note/ }));
		const dialog = await screen.findByRole('dialog');
		await user.click(within(dialog).getByRole('button', { name: 'Reviewed' }));
		await user.click(within(dialog).getByRole('button', { name: 'Add' }));
		const toast = (await screen.findByText('Note added to 2 offers')).textContent;
		await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

		const result = { toast, notes: db.offers.map(o => o.note), toolbar: screen.queryByRole('toolbar') };
		const expected = {
			toast: 'Note added to 2 offers',
			notes: ['kontakt: Anna\nReviewed', 'Reviewed', ''],
			toolbar: null,
		};

		expect(result).toEqual(expected);
	});

	it('does not repeat a note the offer already has', async () => {
		db.offers = [
			makeOffer({ uid: 'a', company: 'Alfa', note: 'Reviewed' }),
			makeOffer({ uid: 'b', company: 'Beta', note: '' }),
		];
		const { user } = renderRoute('/offers/active');
		await waitForOffers('Alfa');

		await user.click(pick('Alfa'));
		await user.click(pick('Beta'));
		await user.click(within(bar()).getByRole('button', { name: /Add note/ }));
		const dialog = await screen.findByRole('dialog');
		await user.type(within(dialog).getByRole('textbox', { name: 'Note text' }), 'Reviewed');
		await user.click(within(dialog).getByRole('button', { name: 'Add' }));

		const result = {
			toast: (await screen.findByText(/already had it/)).textContent, // the toast of the previous test may still be shown
			notes: db.offers.map(o => o.note),
		};
		const expected = { toast: 'Note added to 1 offer (1 already had it)', notes: ['Reviewed', 'Reviewed'] };

		expect(result).toEqual(expected);
	});

	it('cannot save an empty note', async () => {
		const { user } = renderRoute('/offers/active');
		await waitForOffers('Alfa');

		await user.click(pick('Alfa'));
		await user.click(within(bar()).getByRole('button', { name: /Add note/ }));
		const dialog = await screen.findByRole('dialog');

		const result = (within(dialog).getByRole('button', { name: 'Add' }) as HTMLButtonElement).disabled;
		const expected = true;

		expect(result).toBe(expected);
	});
});
