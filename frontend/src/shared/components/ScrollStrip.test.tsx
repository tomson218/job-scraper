import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ScrollStrip } from '@/shared/components/ScrollStrip';

/** jsdom has no layout: a 300 px wide strip of 1000 px of tabs, scrolled to `scrollLeft`. */
function fakeStrip(scrollLeft: number) {
	vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
	vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(1000);
	vi.spyOn(HTMLElement.prototype, 'scrollLeft', 'get').mockReturnValue(scrollLeft);
	vi.spyOn(HTMLElement.prototype, 'scrollLeft', 'set').mockImplementation(() => {});
}

const renderStrip = () =>
	render(
		<MemoryRouter>
			<ScrollStrip>
				<li>New</li>
				<li>Hidden</li>
			</ScrollStrip>
		</MemoryRouter>,
	);

const arrowNames = () => screen.queryAllByRole('button').map(button => button.getAttribute('aria-label'));

describe('ScrollStrip', () => {
	beforeEach(() => {
		HTMLElement.prototype.scrollBy ??= () => {};
	});

	it('at the start shows only the arrow to the right', () => {
		fakeStrip(0);
		renderStrip();

		const result = arrowNames();

		const expected = ['Scroll right'];
		expect(result).toEqual(expected);
	});

	it('in the middle shows both arrows', () => {
		fakeStrip(350);
		renderStrip();

		const result = arrowNames();

		const expected = ['Scroll left', 'Scroll right'];
		expect(result).toEqual(expected);
	});

	it('scrolls most of its width to the right with the right arrow', async () => {
		fakeStrip(0);
		const scrollBy = vi.spyOn(HTMLElement.prototype, 'scrollBy').mockImplementation(() => {});
		const user = userEvent.setup();
		renderStrip();

		await user.click(screen.getByRole('button', { name: 'Scroll right' }));

		const result = scrollBy.mock.calls[0][0];
		const expected = { left: 210, behavior: 'smooth' };
		expect(result).toEqual(expected);
	});
});
