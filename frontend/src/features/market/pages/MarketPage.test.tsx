import { screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { chooseOption, renderRoute } from '@/test/render';
import { db } from '@/test/mockDb';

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

		await chooseOption(user, 'Compare with CV', 'Data');
		await chooseOption(user, 'Offers from', 'all');
		await waitFor(() => expect(db.lastMarketParams).toBe('cv=cv1'));

		const result = db.lastMarketParams;
		const expected = 'cv=cv1';

		expect(result).toBe(expected);
	});

	it('"Learn first" lists the most demanded skills missing from the CV', async () => {
		renderRoute('/market');
		const section = await screen.findByRole('region', { name: 'Learn first' });

		const result = within(section)
			.getAllByRole('listitem')
			.map(li => li.textContent);
		const expected = ['Docker · 40% of offers'];

		expect(result).toEqual(expected);
	});

	it('choosing a role narrows the report to those job categories', async () => {
		const { user } = renderRoute('/market');
		await screen.findByRole('table');

		await user.click(screen.getByRole('combobox', { name: 'Role' }));
		await user.click(await screen.findByRole('checkbox', { name: /Python/ }));
		await waitFor(() => expect(db.lastMarketParams).toBe('days=30&categories=backend.python'));

		const result = screen.getByRole('heading', { name: /Learn first/ }).textContent;
		const expected = 'Learn first – most demanded in Backend › Python offers, missing from your CV';

		expect(result).toBe(expected);
	});
});
