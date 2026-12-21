import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeOffer } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { OfferWarnings } from '@/features/offers/components/OfferWarnings';
import type { Offer } from '@/features/offers/types/offer';

function renderWarnings(over: Partial<Offer>) {
	const { container } = renderWithProviders(
		<ul>
			<OfferWarnings offer={makeOffer({ keywords: '', tags: '', ...over })} />
		</ul>,
	);
	return within(container)
		.queryAllByRole('listitem')
		.map(li => li.textContent?.trim());
}

describe('OfferWarnings', () => {
	it('a plain offer has no warnings', () => {
		const result = renderWarnings({});

		expect(result).toEqual([]);
	});

	it('shows "? experience" only for a starred offer that does not state the years', () => {
		const result = [
			renderWarnings({ starred: 1 }).includes('? experience'),
			renderWarnings({ starred: 0 }).includes('? experience'),
			renderWarnings({ starred: 1, req_years: 2 }).includes('? experience'),
		];
		const expected = [true, false, false];

		expect(result).toEqual(expected);
	});

	it('warns about a due follow-up, unmet requirements, excluding phrases and an automatic rule', () => {
		const items = renderWarnings({
			followup_due: 9,
			req_issues: ['no UoP'],
			content_flags: ['B2B only', 'cold calling'],
			rule_name: 'Tylko B2B',
		});

		const result = {
			followup: items.includes('9 days without a reply'),
			flags: items.includes('in the text: B2B only, cold calling'),
			rule: screen.getByText('Tylko B2B').closest('[title]')?.getAttribute('title'),
			count: items.length,
		};
		const expected = {
			followup: true,
			flags: true,
			rule: 'Changed automatically by the rule "Tylko B2B"',
			count: 4,
		};
		expect(result).toEqual(expected);
	});
});
