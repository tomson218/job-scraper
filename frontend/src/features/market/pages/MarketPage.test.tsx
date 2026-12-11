import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '@/test/render';
import { db } from '@/test/server';

const rowNames = () =>
	within(screen.getByRole('table'))
		.getAllByRole('rowheader')
		.map(th => th.textContent);

describe('/market view – skill gap report', () => {
	it('lists the demanded skills and marks the ones missing from the CV', async () => {
		renderRoute('/market');
		await screen.findByRole('table');

		const result = {
			rows: rowNames(),
			dockerMissing: within(screen.getByRole('row', { name: /Docker/ })).queryByText(/not in CV/) !== null,
			summary: screen.getByText(/Counted/).textContent,
		};
		const expected = {
			rows: ['SQL', 'Docker', 'Python'],
			dockerMissing: true,
			summary: 'Counted 10 active offers · missing from CV: 1 of 3 most frequent skills',
		};

		expect(result).toEqual(expected);
	});

	it('"Only missing from CV" leaves only the gaps', async () => {
		const { user } = renderRoute('/market');
		await screen.findByRole('table');

		await user.click(screen.getByLabelText('Only missing from CV'));

		const result = rowNames();
		const expected = ['Docker'];

		expect(result).toEqual(expected);
	});

	it('changing the CV profile and period asks the server again', async () => {
		const { user } = renderRoute('/market');
		await screen.findByRole('table');

		await user.selectOptions(screen.getByLabelText('Compare with CV'), 'cv1');
		await user.selectOptions(screen.getByLabelText('Offers from'), '0');
		await waitFor(() => expect(db.lastMarketParams).toBe('cv=cv1'));

		const result = db.lastMarketParams;
		const expected = 'cv=cv1';

		expect(result).toBe(expected);
	});
});
