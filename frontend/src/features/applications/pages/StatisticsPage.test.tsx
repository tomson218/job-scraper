import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '@/test/render';
import { db } from '@/test/mockDb';

describe('StatisticsPage', () => {
	it('shows the outcomes by job board and by CV profile', async () => {
		renderRoute('/statistics');

		const table = await screen.findByRole('table', { name: 'By job board' });
		const row = within(table).getByRole('row', { name: /OLX praca/ });

		const result = within(row)
			.getAllByRole('cell')
			.map(cell => cell.textContent);
		const expected = ['2', '1 (50%)', '1 (50%)', '0 (0%)', '1 (50%)'];
		expect(result).toEqual(expected);
	});

	it('says so when there are no applications', async () => {
		db.applicationStats = {
			total: { applications: 0, replies: 0, interviews: 0, rejections: 0, waiting: 0 },
			by_source: [],
			by_cv: [],
		};

		renderRoute('/statistics');

		const result = (await screen.findByText(/No applications yet/)).tagName;
		const expected = 'P';
		expect(result).toEqual(expected);
	});
});
