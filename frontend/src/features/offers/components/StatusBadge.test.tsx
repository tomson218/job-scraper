import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StarredBadge, StatusBadge } from '@/features/offers/components/StatusBadge';
import { renderWithProviders } from '@/test/render';

describe('StatusBadge', () => {
	it('shows the status label', () => {
		renderWithProviders(<StatusBadge status='applied' />);

		const result = screen.getByText('Applied').dataset.status;
		const expected = 'applied';

		expect(result).toBe(expected);
	});

	it('shows nothing for a new offer', () => {
		const { container } = renderWithProviders(<StatusBadge status='new' />);

		const result = container.textContent;
		const expected = '';

		expect(result).toBe(expected);
	});

	it('gives interesting, applied and starred offers different colours', () => {
		renderWithProviders(
			<>
				<StatusBadge status='interesting' />
				<StatusBadge status='applied' />
				<StarredBadge />
			</>,
		);
		const classes = ['Interesting', 'Applied', 'Starred'].map(name => screen.getByText(name).className);

		const result = new Set(classes).size;
		const expected = 3;

		expect(result).toBe(expected);
	});
});
