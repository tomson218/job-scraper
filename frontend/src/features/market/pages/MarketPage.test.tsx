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
			dockerMissing: within(screen.getByRole('row', { name: /Docker/ })).queryByText(/brak w CV/) !== null,
			summary: screen.getByText(/Policzono/).textContent,
		};
		const expected = {
			rows: ['SQL', 'Docker', 'Python'],
			dockerMissing: true,
			summary: 'Policzono 10 aktywnych ofert · brak w CV: 1 z 3 najczęstszych umiejętności',
		};

		expect(result).toEqual(expected);
	});

	it('"Tylko brakujące w CV" leaves only the gaps', async () => {
		const { user } = renderRoute('/market');
		await screen.findByRole('table');

		await user.click(screen.getByLabelText('Tylko brakujące w CV'));

		const result = rowNames();
		const expected = ['Docker'];

		expect(result).toEqual(expected);
	});

	it('changing the CV profile and period asks the server again', async () => {
		const { user } = renderRoute('/market');
		await screen.findByRole('table');

		await user.selectOptions(screen.getByLabelText('Porównaj z CV'), 'cv1');
		await user.selectOptions(screen.getByLabelText('Oferty z okresu'), '0');
		await waitFor(() => expect(db.lastMarketParams).toBe('cv=cv1'));

		const result = db.lastMarketParams;
		const expected = 'cv=cv1';

		expect(result).toBe(expected);
	});
});
