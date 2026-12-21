import { afterEach, describe, expect, it } from 'vitest';
import { dictionary } from '@/shared/translations/dictionary';
import { resetLanguage, setLanguage } from '@/shared/translations/language';
import { label, t } from '@/shared/translations/translate';

const placeholders = (text: string) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();
const isCounted = (key: string) => key.includes('|') && key.includes('{count}');

describe('t', () => {
	afterEach(() => resetLanguage());

	it('returns the English text, with its parameters, by default', () => {
		const result = t('Fetching: {name}', { name: 'Pracuj' });
		const expected = 'Fetching: Pracuj';

		expect(result).toBe(expected);
	});

	it('returns the Polish text after switching the language', () => {
		setLanguage('pl');

		const result = t('Settings');
		const expected = 'Ustawienia';

		expect(result).toBe(expected);
	});

	it('picks the plural form for the count in each language', () => {
		const key = '{count} offer|{count} offers' as const;
		const english = [1, 2, 5].map(count => t(key, { count }));
		setLanguage('pl');
		const polish = [1, 2, 5].map(count => t(key, { count }));

		const result = { english, polish };
		const expected = {
			english: ['1 offer', '2 offers', '5 offers'],
			polish: ['1 oferta', '2 oferty', '5 ofert'],
		};

		expect(result).toEqual(expected);
	});

	it('keeps a "|" that is not a plural separator when there is no count', () => {
		const text =
			'Separate variants with "|" – the first goes to the job board searches, the rest are used for matching, e.g.';

		const result = t(text);
		const expected = text;

		expect(result).toBe(expected);
	});
});

describe('label', () => {
	afterEach(() => resetLanguage());

	it('translates a label from the data that the dictionary knows and leaves the rest as it is', () => {
		setLanguage('pl');

		const result = [label('Internship'), label('Kraków')];
		const expected = ['Staż', 'Kraków'];

		expect(result).toEqual(expected);
	});
});

describe('Polish dictionary', () => {
	it('every Polish text has the same parameters as its English key', () => {
		const result = Object.entries(dictionary).filter(
			([en, pl]) => placeholders(en).join() !== placeholders(pl).join(),
		);
		const expected: [string, string][] = [];

		expect(result).toEqual(expected);
	});

	it('every counted text with plural forms has the three Polish forms', () => {
		const result = Object.entries(dictionary).filter(([en, pl]) => isCounted(en) && pl.split('|').length !== 3);
		const expected: [string, string][] = [];

		expect(result).toEqual(expected);
	});
});
