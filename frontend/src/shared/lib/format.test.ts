import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ago, lines, splitList } from '@/shared/lib/format';

describe('ago', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-11-11T12:00:00Z'));
	});
	afterEach(() => vi.useRealTimers());

	it.each([
		['2026-11-11T11:59:50Z', '1 min temu'],
		['2026-11-11T11:30:00Z', '30 min temu'],
		['2026-11-11T09:00:00Z', '3 godz. temu'],
		['2026-11-10T12:00:00Z', 'wczoraj'],
		['2026-11-06T12:00:00Z', '5 dni temu'],
	])('%s -> %s', (iso, expected) => {
		const result = ago(iso);

		expect(result).toBe(expected);
	});

	it('older than a month -> a date', () => {
		const result = ago('2026-09-01T12:00:00Z');
		const expected = new Date('2026-09-01T12:00:00Z').toLocaleDateString('pl-PL');

		expect(result).toBe(expected);
	});

	it('empty / invalid -> empty text', () => {
		const result = [ago(''), ago(null), ago('nie-data')];
		const expected = ['', '', ''];

		expect(result).toEqual(expected);
	});
});

describe('lines', () => {
	it('splits by lines, trims, skips empty ones', () => {
		const result = lines(' SQL \n\n Python|Py \n');
		const expected = ['SQL', 'Python|Py'];

		expect(result).toEqual(expected);
	});

	it('optionally also by commas', () => {
		const result = { withCommas: lines('SQL, Python\nExcel', true), withoutCommas: lines('SQL, Python', false) };
		const expected = { withCommas: ['SQL', 'Python', 'Excel'], withoutCommas: ['SQL, Python'] };

		expect(result).toEqual(expected);
	});
});

describe('splitList', () => {
	it("backend list 'a, b' -> array", () => {
		const result = [splitList('SQL, Python'), splitList(''), splitList(null)];
		const expected = [['SQL', 'Python'], [], []];

		expect(result).toEqual(expected);
	});
});
