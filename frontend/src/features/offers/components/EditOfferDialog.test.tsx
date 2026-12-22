import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeOffer, makeUser } from '@/test/fixtures';
import { chooseOption, renderRoute, waitForOffers } from '@/test/render';
import { db } from '@/test/mockDb';
import { chooseMoreAction, openMoreActions } from '@/test/offerList';

/** A control by name, as a button on the page or an item of the open "More actions" menu. */
const hasControl = (name: string) =>
	[...screen.queryAllByRole('button'), ...screen.queryAllByRole('menuitem')].some(el =>
		new RegExp(name).test(el.getAttribute('aria-label') ?? el.textContent ?? ''),
	);

describe('EditOfferDialog – an admin corrects a shared offer', () => {
	it('saves only the changed fields and shows the corrected title', async () => {
		db.offers = [makeOffer({ uid: 'a', title: 'Analityk', company: 'Alfa', salary_min: null, salary_period: '' })];
		const { user } = renderRoute('/offers/all');
		await waitForOffers('Alfa');

		await chooseMoreAction(user, 'Edit offer');
		const dialog = await screen.findByRole('dialog');
		const title = within(dialog).getByLabelText('Title');
		await user.clear(title);
		await user.type(title, 'Data Analyst');
		await user.type(within(dialog).getByLabelText('Lowest salary'), '9000');
		await chooseOption(user, 'Pay period', 'per month');
		await user.click(within(dialog).getByRole('button', { name: 'Save' }));
		await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

		const result = {
			saved: [db.offers[0].title, db.offers[0].salary_min, db.offers[0].salary_period],
			shown: await screen.findByText('Data Analyst'),
		};
		const expected = { saved: ['Data Analyst', 9000, 'month'], shown: expect.anything() };

		expect(result).toEqual(expected);
	});

	it('cannot be saved with a reversed salary range', async () => {
		db.offers = [makeOffer({ uid: 'a', company: 'Alfa', salary_min: 9000, salary_max: 12000 })];
		const { user } = renderRoute('/offers/all');
		await waitForOffers('Alfa');

		await chooseMoreAction(user, 'Edit offer');
		const dialog = await screen.findByRole('dialog');
		const highest = within(dialog).getByLabelText('Highest salary');
		await user.clear(highest);
		await user.type(highest, '5000');

		const result = {
			disabled: within(dialog).getByRole('button', { name: 'Save' }).hasAttribute('disabled'),
			reason: within(dialog).getByRole('status').textContent,
		};
		const expected = { disabled: true, reason: 'The lowest salary cannot be higher than the highest' };

		expect(result).toEqual(expected);
	});
});

describe('Admin-only actions are hidden from a plain user', () => {
	it('an admin sees the fetch, check, edit and employer-link buttons', async () => {
		db.offers = [makeOffer({ uid: 'a', company: 'Alfa', company_url: 'https://alfa.example.com/job' })];
		const { user } = renderRoute('/offers/all');
		await waitForOffers('Alfa');
		await openMoreActions(user);

		const result = [
			'Fetch new offers',
			'Check if still online',
			'Check this tab',
			'Check expired offers',
			'Edit offer',
			'Change the link to the employer’s site',
		].map(hasControl);
		const expected = [true, true, true, true, true, true];

		expect(result).toEqual(expected);
	});

	it('a plain user keeps their own actions but not the shared ones', async () => {
		db.user = makeUser({ role: 'user' });
		db.offers = [makeOffer({ uid: 'a', company: 'Alfa', company_url: 'https://alfa.example.com/job' })];
		const { user } = renderRoute('/offers/all');
		await waitForOffers('Alfa');
		await openMoreActions(user);

		const result = [
			'Fetch new offers',
			'Check if still online',
			'Check this tab',
			'Check expired offers',
			'Edit offer',
			'Change the link to the employer’s site',
			'Starred',
			'Note',
		].map(hasControl);
		const expected = [false, false, false, false, false, false, true, true];

		expect(result).toEqual(expected);
	});
});
