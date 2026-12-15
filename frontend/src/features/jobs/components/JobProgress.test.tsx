import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { idleJob } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { db } from '@/test/server';
import { JobProgress } from '@/features/jobs/components/JobProgress';
import type { JobStatus } from '@/features/jobs/types/jobStatus';

function renderProgress(job: JobStatus) {
	db.job = job;
	return renderWithProviders(<JobProgress />);
}

const heading = () => screen.findByRole('heading', { level: 2 });

describe('JobProgress', () => {
	it('a finished job sums up new offers, the online check, the commute and the boards with problems', async () => {
		renderProgress({
			...idleJob,
			stats: { justjoin: { found: 10, new: 2 }, pracuj: { found: 0, new: 0, error: 'HTTP 403' } },
			alive: { checked: 5, dead: 1 },
			travel: { checked: 3 },
		});
		const expected =
			'Done – 2 new offers · checked 5, expired 1 · commute computed for 3 offers · problems: pracuj.pl';

		await waitFor(async () => expect((await heading()).textContent).toBe(expected));
	});

	it('a finished job with nothing to report says only "Done"', async () => {
		renderProgress({ ...idleJob, stats: undefined, alive: { checked: 0 } });

		const result = (await heading()).textContent;
		const expected = 'Done';

		expect(result).toBe(expected);
	});

	it('while fetching it names the board and counts the boards, with a stop button', async () => {
		renderProgress({ ...idleJob, running: true, phase: 'scrape', current: 'pracuj.pl', done: 0, total: 50 });

		await screen.findByText('Fetching: pracuj.pl');

		const result = {
			count: /^\d+\/50 job boards$/.test(screen.getByRole('status').textContent ?? ''),
			stop: screen.queryByRole('button', { name: 'stop' }) !== null,
		};
		const expected = { count: true, stop: true };
		expect(result).toEqual(expected);
	});

	it('before the first board it says the job is starting', async () => {
		renderProgress({ ...idleJob, running: true, phase: '', current: '', done: 0, total: 50 });

		const result = (await heading()).textContent;
		const expected = 'Starting…';

		expect(result).toBe(expected);
	});

	it('the online check counts offers instead of boards', async () => {
		renderProgress({ ...idleJob, running: true, phase: 'alive', done: 0, total: 50 });

		await screen.findByText('Checking whether offers are still online…');

		const result = /^\d+\/50 offers$/.test(screen.getByRole('status').textContent ?? '');
		const expected = true;
		expect(result).toBe(expected);
	});

	it('the commute phase has its own title', async () => {
		renderProgress({ ...idleJob, running: true, phase: 'travel', done: 0, total: 50 });

		const result = (await screen.findByText('Computing distance and driving time…')).tagName;
		const expected = 'H2';

		expect(result).toBe(expected);
	});

	it('shows and hides the log', async () => {
		const { user } = renderProgress({ ...idleJob, log: ['10:00:00  Start', '10:00:05  Done.'] });

		await user.click(await screen.findByRole('button', { name: 'show log' }));
		const shown = document.querySelector('pre')?.textContent;
		await user.click(screen.getByRole('button', { name: 'hide log' }));

		const result = { shown, hidden: document.querySelector('pre') };
		const expected = { shown: '10:00:00  Start\n10:00:05  Done.', hidden: null };
		expect(result).toEqual(expected);
	});

	it('the stop button asks the server to stop and tells the user', async () => {
		const { user } = renderProgress({ ...idleJob, running: true, phase: 'scrape', done: 0, total: 50 });

		await user.click(await screen.findByRole('button', { name: 'stop' }));

		const result = (await screen.findByText('Stopping after the current request…')).textContent;
		const expected = 'Stopping after the current request…';
		expect(result).toBe(expected);
	});
});
