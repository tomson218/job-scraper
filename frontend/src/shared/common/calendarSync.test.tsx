import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import { db } from '@/test/mockDb';
import { renderRoute, waitForOffers } from '@/test/render';
import { chooseMoreAction } from '@/test/offerList';

async function saveInterviewDate() {
	db.offers = [makeOffer({ uid: 'a', company: 'Alfa', status: 'applied' })];
	const { user } = renderRoute('/offers/all');
	await waitForOffers('Alfa');
	await chooseMoreAction(user, 'Interview date');
	const dialog = await screen.findByRole('dialog');
	fireEvent.change(within(dialog).getByLabelText('Date and time'), { target: { value: '2099-12-10T14:30' } });
	await user.click(within(dialog).getByRole('button', { name: 'Save' }));
}

describe('Google Calendar after saving an interview date', () => {
	it('says the calendar was updated', async () => {
		db.calendarSync = { calendar: 'created' };

		await saveInterviewDate();

		const result = await screen.findByText('Google Calendar updated');
		expect(result).toBeTruthy();
	});

	it('says why the calendar was not updated, while the date stays saved', async () => {
		db.calendarSync = { calendar_error: 'Google Calendar: no access' };

		await saveInterviewDate();
		const toast = await screen.findByText('Saved, but not in Google Calendar: Google Calendar: no access');

		const result = { toast: !!toast, saved: db.offers[0].interview_at };
		const expected = { toast: true, saved: '2099-12-10T14:30' };
		expect(result).toEqual(expected);
	});
});
