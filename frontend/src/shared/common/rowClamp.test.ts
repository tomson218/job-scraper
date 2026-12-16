import { describe, expect, it } from 'vitest';
import { clampRow, lineNumbers, type RowItem } from '@/shared/common/rowClamp';

const chip = (top: number, height = 28): RowItem => ({ top, bottom: top + height, isOption: true });
const separator = (top: number): RowItem => ({ top, bottom: top + 24, isOption: false });

describe('lineNumbers', () => {
	it('puts centred items of different heights into the same line', () => {
		const result = lineNumbers([chip(0, 32), chip(2), chip(40), chip(42, 24)]);

		const expected = [0, 0, 1, 1];
		expect(result).toEqual(expected);
	});

	it('keeps an item without a size in the line before it', () => {
		const result = lineNumbers([chip(0), { top: 0, bottom: 0, isOption: true }, chip(36)]);

		const expected = [0, 0, 1];
		expect(result).toEqual(expected);
	});
});

describe('clampRow', () => {
	it('hides nothing when the row fits in the allowed lines', () => {
		const result = clampRow([chip(0), chip(0), chip(36)], 2);

		const expected = { hiddenCount: 0, firstHidden: -1, height: 0 };
		expect(result).toEqual(expected);
	});

	it('cuts the row after the allowed lines and counts only the options below them', () => {
		const result = clampRow([chip(0), chip(36), chip(72), separator(74), chip(72), chip(108)], 2);

		const expected = { hiddenCount: 3, firstHidden: 2, height: 64 };
		expect(result).toEqual(expected);
	});
});
