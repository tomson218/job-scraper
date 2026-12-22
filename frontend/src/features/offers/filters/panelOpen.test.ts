import { beforeEach, describe, expect, it } from 'vitest';
import { readPanelOpen, storePanelOpen } from '@/features/offers/filters/panelOpen';

describe('panelOpen – the filter panel remembers being open', () => {
	beforeEach(() => localStorage.clear());

	it('is closed until it has been opened, then stays as it was left', () => {
		const first = readPanelOpen();
		storePanelOpen(true);
		const afterOpening = readPanelOpen();
		storePanelOpen(false);
		const afterClosing = readPanelOpen();

		const result = { first, afterOpening, afterClosing };
		const expected = { first: false, afterOpening: true, afterClosing: false };
		expect(result).toEqual(expected);
	});
});
