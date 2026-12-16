import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderRoute } from '@/test/render';

const menuButton = () => screen.findByRole('button', { name: /Open menu|Close menu/ });

describe('Header hamburger menu', () => {
	it('starts closed', async () => {
		renderRoute('/settings');

		const result = (await menuButton()).getAttribute('aria-expanded');
		const expected = 'false';

		expect(result).toBe(expected);
	});

	it('opens on click and points at the view menu and the header buttons', async () => {
		const { user } = renderRoute('/settings');

		await user.click(await menuButton());
		const button = await menuButton();
		const nav = screen.getByRole('navigation', { name: 'Views' });
		const tasks = screen.getByRole('list', { name: 'Background tasks' });

		const result = {
			expanded: button.getAttribute('aria-expanded'),
			label: button.getAttribute('aria-label'),
			controls: button.getAttribute('aria-controls'),
		};
		const expected = { expanded: 'true', label: 'Close menu', controls: `${nav.id} ${tasks.id}` };

		expect(result).toEqual(expected);
	});

	it('closes after choosing a view', async () => {
		const { user, location } = renderRoute('/settings');
		await user.click(await menuButton());

		await user.click(screen.getByRole('link', { name: 'Market' }));

		const result = { expanded: (await menuButton()).getAttribute('aria-expanded'), path: location() };
		const expected = { expanded: 'false', path: '/market' };

		expect(result).toEqual(expected);
	});

	it('closes on Escape', async () => {
		const { user } = renderRoute('/settings');
		await user.click(await menuButton());

		await user.keyboard('{Escape}');

		const result = (await menuButton()).getAttribute('aria-expanded');
		const expected = 'false';

		expect(result).toBe(expected);
	});
});
