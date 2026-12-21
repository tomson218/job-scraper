import { describe, expect, it } from 'vitest';
import { pluralForm } from '@/shared/translations/plural';

const POLISH = '{count} oferta|{count} oferty|{count} ofert';

describe('pluralForm', () => {
	it.each([
		[1, '{count} oferta'],
		[2, '{count} oferty'],
		[4, '{count} oferty'],
		[5, '{count} ofert'],
		[12, '{count} ofert'],
		[14, '{count} ofert'],
		[22, '{count} oferty'],
		[25, '{count} ofert'],
		[0, '{count} ofert'],
	])('Polish: %i takes "%s"', (n, expected) => {
		const result = pluralForm(POLISH, 'pl', n);

		expect(result).toBe(expected);
	});

	it.each([
		[1, '{count} offer'],
		[0, '{count} offers'],
		[2, '{count} offers'],
		[12, '{count} offers'],
	])('English: %i takes "%s"', (n, expected) => {
		const result = pluralForm('{count} offer|{count} offers', 'en', n);

		expect(result).toBe(expected);
	});

	it('uses the last form when the text has fewer forms than the language', () => {
		const result = pluralForm('{count} min temu', 'pl', 5);
		const expected = '{count} min temu';

		expect(result).toBe(expected);
	});
});
