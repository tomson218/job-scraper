import { screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeMeta } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { RunsSection } from '@/features/settings/components/RunsSection';

const runsList = () => within(screen.getByRole('list', { name: 'Recent fetches' }));

describe('RunsSection', () => {
	it('says when nothing has been fetched yet', () => {
		renderWithProviders(<RunsSection meta={makeMeta({ runs: [] })} />);

		const result = runsList().getByRole('listitem').textContent;
		const expected = 'Nothing has been fetched yet.';

		expect(result).toBe(expected);
	});

	it('lists found and new offers per job board and marks the boards that failed', () => {
		const runs = [
			{
				finished: '2026-12-14T08:00:00',
				stats: {
					justjoin: { found: 10, new: 2 },
					pracuj: { found: 0, new: 0, error: 'HTTP 403' },
					olx: { found: 4, new: 0 },
				},
			},
		];
		renderWithProviders(<RunsSection meta={makeMeta({ runs })} />);

		const item = runsList().getByRole('listitem');
		const failed = within(item).getByText('pracuj.pl: error');
		const result = {
			text: item.textContent?.split('—')[1],
			failedTitle: failed.getAttribute('title'),
			time: item.querySelector('time')?.getAttribute('datetime'),
		};
		const expected = {
			text: 'justjoin.it: 10 (+2) · pracuj.pl: error · olx: 4 (+0)',
			failedTitle: 'HTTP 403',
			time: '2026-12-14T08:00:00',
		};
		expect(result).toEqual(expected);
	});
});
