import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SalaryComparison } from '@/features/offers/components/SalaryComparison';

describe('SalaryComparison', () => {
	it('shows the difference and what it was compared with', () => {
		const compare = { difference: -15, group: 'Data', region: 'all Poland', typical: 12000, count: 8 };

		render(<SalaryComparison compare={{ ...compare, verdict: 'below' }} />);

		const result = screen.getByText('▼ 15% below typical').title;
		const expected = 'Data, all Poland: typically 12,000 PLN/month (8 offers)';
		expect(result).toEqual(expected);
	});
});
