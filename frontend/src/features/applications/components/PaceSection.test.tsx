import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '@/test/render';
import { db } from '@/test/server';

const today = () => screen.findByRole('article', { name: 'Today' });

describe("PaceSection – the pace of the search and today's goal", () => {
	it("shows today's progress capped by the new offers, and the backlog", async () => {
		renderRoute('/statistics');
		const card = await today();

		const result = {
			progress: within(card).getByText('3 / 6').textContent,
			cap: within(card).getByText(/new offers today/).textContent,
			backlog: within(card).getByText(/Waiting for you/).textContent,
		};
		const expected = {
			progress: '3 / 6',
			cap: "Only 6 new offers today, so today's target is 6 instead of 10.",
			backlog: 'Waiting for you: 31 interesting, 12 starred not applied to yet.',
		};

		expect(result).toEqual(expected);
	});

	it('lists the buckets newest first', async () => {
		renderRoute('/statistics');
		const table = await screen.findByRole('table', { name: 'Per day' });

		const result = within(table)
			.getAllByRole('rowheader')
			.map(th => th.textContent);
		const expected = ['2026-12-12', '2026-12-11'];

		expect(result).toEqual(expected);
	});

	it("saving a lower goal saves it and recomputes today's target", async () => {
		const { user } = renderRoute('/statistics');
		const card = await today();

		await user.clear(within(card).getByLabelText('Daily goal'));
		await user.type(within(card).getByLabelText('Daily goal'), '4');
		await user.click(within(card).getByRole('button', { name: 'Save goal' }));
		await waitFor(() => expect(screen.getByText('3 / 4')).toBeDefined());

		const result = { saved: db.config.daily_goal, left: screen.getByText(/left for today/).textContent };
		const expected = { saved: 4, left: '3 / 4 applications · 1 left for today' };

		expect(result).toEqual(expected);
	});

	it('switching to weeks asks for weekly buckets', async () => {
		const { user } = renderRoute('/statistics');
		await screen.findByRole('table', { name: 'Per day' });

		await user.selectOptions(screen.getByLabelText('Show'), 'week');

		const result = (await screen.findByRole('table', { name: 'Per week' })).tagName;
		const expected = 'TABLE';

		expect(result).toBe(expected);
	});
});
