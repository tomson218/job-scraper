import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute, waitForOffers } from '@/test/render';

describe('ListActions', () => {
	it('on a phone the list actions open behind one button', async () => {
		const { user } = renderRoute('/offers/all');
		await waitForOffers();
		const actions = screen.getByRole('region', { name: 'List actions' });
		const toggle = within(actions).getByRole('button', { name: 'List actions' });
		const menu = within(actions).getByRole('list');
		const closed = {
			expanded: toggle.getAttribute('aria-expanded'),
			hidden: menu.className.includes('max-md:hidden'),
		};

		await user.click(toggle);

		const result = {
			closed,
			open: { expanded: toggle.getAttribute('aria-expanded'), hidden: menu.className.includes('max-md:hidden') },
			controls: toggle.getAttribute('aria-controls') === menu.id,
		};
		const expected = {
			closed: { expanded: 'false', hidden: true },
			open: { expanded: 'true', hidden: false },
			controls: true,
		};
		expect(result).toEqual(expected);
	});
});
