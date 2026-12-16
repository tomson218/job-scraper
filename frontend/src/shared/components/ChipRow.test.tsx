import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ChipRow } from '@/shared/components/ChipRow';

const CHIP_HEIGHT = 28;
const LINE = 36;

/** jsdom has no layout: every chip reports the line written in its data-line attribute. */
function fakeLayout() {
	vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
		return Number(this.dataset.line ?? 0) * LINE;
	});
	vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
		return this.dataset.line === undefined ? 0 : CHIP_HEIGHT;
	});
}

const narrowScreen = (matches: boolean) =>
	vi.spyOn(window, 'matchMedia').mockReturnValue({
		matches,
		addEventListener: () => {},
		removeEventListener: () => {},
	} as unknown as MediaQueryList);

const renderRow = () =>
	render(
		<ChipRow>
			{[0, 0, 1, 1, 2, 2, 3].map((line, i) => (
				<span key={i} data-line={line}>
					chip {i}
				</span>
			))}
		</ChipRow>,
	);

describe('ChipRow', () => {
	beforeEach(fakeLayout);

	it('on a phone shows two lines and how many options are below them', () => {
		narrowScreen(true);
		renderRow();

		const result = {
			button: screen.getByRole('button').textContent,
			inert: screen.getAllByText(/chip/).map(chip => chip.inert),
		};

		const expected = { button: '+3 more', inert: [false, false, false, false, true, true, true] };
		expect(result).toEqual(expected);
	});

	it('shows every option after "+N more" and offers to show less', async () => {
		narrowScreen(true);
		const user = userEvent.setup();
		renderRow();

		await user.click(screen.getByRole('button', { name: '+3 more' }));

		const result = {
			button: screen.getByRole('button', { expanded: true }).textContent,
			inert: screen.getAllByText(/chip/).some(chip => chip.inert),
		};
		const expected = { button: 'Show less', inert: false };
		expect(result).toEqual(expected);
	});

	it('hides nothing on a wide screen', () => {
		narrowScreen(false);
		renderRow();

		const result = {
			button: screen.queryByRole('button'),
			inert: screen.getAllByText(/chip/).some(chip => chip.inert),
		};

		const expected = { button: null, inert: false };
		expect(result).toEqual(expected);
	});
});
