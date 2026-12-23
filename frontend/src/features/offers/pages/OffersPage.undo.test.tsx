// Undo from the notification after changing the status of one offer or of many at once.
import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { db } from '@/test/mockDb';
import { offerItem, renderOffers } from '@/test/offerList';

const findOffer = (uid: string) => db.offers.find(o => o.uid === uid)!;
const stateOf = (uid: string) => ({ status: findOffer(uid).status, starred: findOffer(uid).starred });

describe('undo', () => {
	it('rejecting a starred offer, then "Undo", brings back both its status and its star', async () => {
		Object.assign(findOffer('a'), { status: 'interesting', starred: 1 });
		const { user } = await renderOffers();

		await user.click(within(offerItem('Alfa')).getByRole('button', { name: 'Reject (not for me)' }));
		await waitFor(() => expect(findOffer('a').status).toBe('rejected'));
		await user.click(await screen.findByRole('button', { name: 'Undo' }));
		await waitFor(() => expect(findOffer('a').status).toBe('interesting'));

		const result = stateOf('a');
		const expected = { status: 'interesting', starred: 1 };
		expect(result).toEqual(expected);
	});

	it('moving selected offers says where they went, and "Undo" puts each back as it was', async () => {
		Object.assign(findOffer('a'), { status: 'interesting', starred: 0 });
		Object.assign(findOffer('b'), { status: 'new', starred: 1 });
		const { user } = await renderOffers();
		const boxes = screen.getAllByRole('checkbox', { name: 'Select offer' });

		await user.click(boxes[0]);
		await user.click(boxes[1]);
		const bar = screen.getByRole('toolbar', { name: 'Actions on selected' });
		await user.click(within(bar).getByRole('combobox', { name: /Move to/ }));
		await user.click(await screen.findByRole('option', { name: 'Rejected' }));
		await user.click(within(bar).getByRole('button', { name: 'Move' }));
		const notice = await screen.findByText('Moved 2 offers to "Rejected"');
		const toast = notice.textContent;
		await user.click(
			within(notice.closest('[data-sonner-toast]') as HTMLElement).getByRole('button', { name: 'Undo' }),
		);
		await waitFor(() => expect(findOffer('b').status).toBe('new'));

		const result = { toast, a: stateOf('a'), b: stateOf('b') };
		const expected = {
			toast: 'Moved 2 offers to "Rejected"',
			a: { status: 'interesting', starred: 0 },
			b: { status: 'new', starred: 1 },
		};
		expect(result).toEqual(expected);
	});
});
