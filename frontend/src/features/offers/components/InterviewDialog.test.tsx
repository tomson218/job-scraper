import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import { renderRoute, waitForOffers } from '@/test/render';
import { chooseMoreAction } from '@/test/offerList';
import { db } from '@/test/mockDb';

describe('InterviewDialog – the interview date', () => {
	it('saves the date and moves the offer to Interview, with a calendar link', async () => {
		db.offers = [makeOffer({ uid: 'a', company: 'Alfa', status: 'applied' })];
		const { user } = renderRoute('/offers/all');
		await waitForOffers('Alfa');

		await chooseMoreAction(user, 'Interview date');
		const dialog = await screen.findByRole('dialog');
		fireEvent.change(within(dialog).getByLabelText('Date and time'), { target: { value: '2099-12-10T14:30' } });
		await user.click(within(dialog).getByRole('button', { name: 'Save' }));
		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
		const link = await screen.findByRole('link', { name: /Interview in/ });

		const result = {
			saved: [db.offers[0].interview_at, db.offers[0].status],
			link: link.getAttribute('href')?.endsWith('/offers/a/interview.ics'),
		};
		const expected = { saved: ['2099-12-10T14:30', 'interview'], link: true };

		expect(result).toEqual(expected);
	});
});
