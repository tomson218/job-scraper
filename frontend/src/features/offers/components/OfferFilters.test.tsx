import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '@/test/render';

const filtersButton = () => screen.findByRole('button', { name: /^Filters/ });

describe('Filters button (small screens)', () => {
	it('starts closed and points at the filter panel', async () => {
		renderRoute('/offers/active');
		const button = await filtersButton();

		const result = {
			expanded: button.getAttribute('aria-expanded'),
			controls: button.getAttribute('aria-controls'),
		};
		const expected = {
			expanded: 'false',
			controls: screen.getByRole('region', { name: 'Filters' }).id,
		};

		expect(result).toEqual(expected);
	});

	it('opens and closes the panel', async () => {
		const { user } = renderRoute('/offers/active');

		await user.click(await filtersButton());
		const opened = (await filtersButton()).getAttribute('aria-expanded');
		await user.click(await filtersButton());
		const closed = (await filtersButton()).getAttribute('aria-expanded');

		const result = { opened, closed };
		const expected = { opened: 'true', closed: 'false' };

		expect(result).toEqual(expected);
	});

	it('shows how many panel filters are active', async () => {
		renderRoute('/offers/active?remote=1&salary=1');

		const result = (await filtersButton()).textContent;
		const expected = ' Filters2';

		expect(result).toBe(expected);
	});
});
