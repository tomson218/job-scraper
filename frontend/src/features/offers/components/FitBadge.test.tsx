import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '@/test/render';
import { FitBadge } from '@/features/offers/components/FitBadge';
import type { Fit } from '@/features/offers/types/fit';

const makeFit = (over: Partial<Fit> = {}): Fit => ({
	score: 80,
	profile: 'cv1',
	profile_name: 'Data',
	matched: [],
	missing: [],
	...over,
});

/** Opens the tooltip (Radix opens it on keyboard focus) and returns its text. */
async function tooltipText(fit: Fit) {
	const { user } = renderWithProviders(<FitBadge fit={fit} showProfileName={false} />);
	await user.tab();
	return (await screen.findByRole('tooltip')).textContent;
}

describe('FitBadge', () => {
	it('shows the score and the word "match" when the profile name is hidden', () => {
		renderWithProviders(<FitBadge fit={makeFit({ score: 55 })} showProfileName={false} />);

		const result = screen.getByRole('button').textContent;
		const expected = '55% match';

		expect(result).toBe(expected);
	});

	it('shows the profile name instead of "match" when asked to', () => {
		renderWithProviders(<FitBadge fit={makeFit({ score: 30 })} showProfileName />);

		const result = screen.getByRole('button').textContent;
		const expected = '30% Data';

		expect(result).toBe(expected);
	});

	it('highlights the badge border only for a high score', () => {
		renderWithProviders(
			<>
				<FitBadge fit={makeFit({ score: 90, profile_name: 'High' })} showProfileName />
				<FitBadge fit={makeFit({ score: 20, profile_name: 'Low' })} showProfileName />
			</>,
		);

		const result = [
			screen.getByRole('button', { name: /High/ }).classList.contains('border-primary'),
			screen.getByRole('button', { name: /Low/ }).classList.contains('border-primary'),
		];
		const expected = [true, false];

		expect(result).toEqual(expected);
	});

	it('lists the matched and missing technologies, the level and the required years in the tooltip', async () => {
		const fit = makeFit({ matched: ['SQL', 'Python'], missing: ['Spark'], level: 'mid', req_years: 3 });

		const text = await tooltipText(fit);

		const result = ['SQL, Python', 'Spark', 'mid', 'required 3 years'].every(part => text?.includes(part));
		const expected = true;
		expect(result).toBe(expected);
	});

	it('explains the score when the offer has no technology list', async () => {
		const text = await tooltipText(makeFit());

		const result = {
			explained: text?.includes('no technology list'),
			hasLevel: text?.includes('offer level'),
			hasYears: text?.includes('experience'),
		};
		const expected = { explained: true, hasLevel: false, hasYears: false };

		expect(result).toEqual(expected);
	});
});
