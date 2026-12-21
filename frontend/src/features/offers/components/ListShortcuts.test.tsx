import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute, waitForOffers } from '@/test/render';

describe('ListShortcuts', () => {
	it('on a phone the views, categories and sections open behind one button', async () => {
		const { user } = renderRoute('/offers/all');
		await waitForOffers();
		const toggle = screen.getByRole('button', { name: /Views, categories, sections/ });
		const panel = screen.getByRole('region', { name: 'Views, categories, sections' });
		const closed = {
			expanded: toggle.getAttribute('aria-expanded'),
			hidden: panel.className.includes('max-md:hidden'),
		};

		await user.click(toggle);

		const result = {
			closed,
			open: { expanded: toggle.getAttribute('aria-expanded'), hidden: panel.className.includes('max-md:hidden') },
			controls: toggle.getAttribute('aria-controls') === panel.id,
		};
		const expected = {
			closed: { expanded: 'false', hidden: true },
			open: { expanded: 'true', hidden: false },
			controls: true,
		};
		expect(result).toEqual(expected);
	});
});
