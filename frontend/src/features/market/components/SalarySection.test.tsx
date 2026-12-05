import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '@/test/render';
import { db } from '@/test/server';

describe('SalarySection – typical pay on the Market view', () => {
	it('lists the typical pay per group and region', async () => {
		db.salaries = {
			rows: [{ group: 'Data', region: 'all Poland', typical: 12000, count: 8 }],
			groups: 1,
			min_offers: 5,
		};
		renderRoute('/market');

		const table = await screen.findByRole('table', { name: 'Typical pay' });

		const result = within(table)
			.getAllByRole('cell')
			.map(cell => cell.textContent);
		const expected = ['all Poland', '12,000 PLN', '8'];
		expect(result).toEqual(expected);
	});
});
