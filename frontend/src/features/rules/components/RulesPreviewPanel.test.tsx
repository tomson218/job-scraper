import { screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { idleJob } from '@/test/fixtures';
import { renderWithProviders } from '@/test/render';
import { api, db } from '@/test/mockDb';
import { server } from '@/test/server';
import { RulesPreviewPanel } from '@/features/rules/components/RulesPreviewPanel';
import type { RulesPreview } from '@/features/rules/types/rules';

function previewReturns(preview: RulesPreview) {
	server.use(http.post(api('/rules/preview'), () => HttpResponse.json(preview)));
}

async function openPreview() {
	const r = renderWithProviders(<RulesPreviewPanel body={{ rules: [] }} />);
	await r.user.click(screen.getByRole('button', { name: /Preview: what will the rules do\?/ }));
	await screen.findByText(/The rules will look at/);
	return r;
}

const samples = [
	{ uid: 'a', title: 'Kierowca', company: 'Alfa' },
	{ uid: 'b', title: 'Magazynier', company: '' },
];

describe('RulesPreviewPanel', () => {
	it('sums up the changes and lists each rule with sample offers', async () => {
		previewReturns({
			candidates: 40,
			total: 5,
			unchecked_uids: [],
			rules: [
				{ id: 'r1', name: 'Kierowcy', count: 5, samples },
				{ id: 'r2', name: 'Unused', count: 0, samples: [] },
			],
		});
		await openPreview();

		const result = {
			summary: screen.getByText(/The rules will look at/).textContent,
			rows: screen.getAllByRole('listitem').map(li => li.textContent),
			checkButton: screen.queryByRole('button', { name: /Check them first/ }),
		};
		const expected = {
			summary: 'The rules will look at 40 offers (new, not starred, not touched by rules) and change 5.',
			rows: ['Kierowcy: 5 — Kierowca (Alfa) · Magazynier …', 'Unused: 0'],
			checkButton: null,
		};
		expect(result).toEqual(expected);
	});

	it('offers to check the offers without page content first and starts the online check for them', async () => {
		previewReturns({ candidates: 3, total: 0, unchecked_uids: ['a', 'b'], rules: [] });
		const { user } = await openPreview();

		await user.click(screen.getByRole('button', { name: /Check them first/ }));
		const toast = await screen.findByText(/Checking 2 offers/);

		const result = { toast: toast.textContent, sent: db.lastAliveUids };
		const expected = { toast: 'Checking 2 offers – then click "Preview" again', sent: ['a', 'b'] };
		expect(result).toEqual(expected);
	});

	it('warns when another task is already running', async () => {
		previewReturns({ candidates: 3, total: 0, unchecked_uids: ['a'], rules: [] });
		db.job = { ...idleJob, running: true, total: 100 };
		const { user } = await openPreview();

		await user.click(screen.getByRole('button', { name: /Check them first/ }));

		const result = (await screen.findByText('Another task is running – try again in a moment')).textContent;
		const expected = 'Another task is running – try again in a moment';
		expect(result).toBe(expected);
	});

	it('shows the server error when the preview fails', async () => {
		server.use(http.post(api('/rules/preview'), () => HttpResponse.json({ error: 'bad rule' }, { status: 400 })));
		const { user } = renderWithProviders(<RulesPreviewPanel body={{}} />);

		await user.click(screen.getByRole('button', { name: /Preview/ }));

		const result = (await screen.findByText(/bad rule|400/)).textContent !== '';
		const expected = true;
		expect(result).toBe(expected);
	});
});
