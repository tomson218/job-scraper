// t('Offers') – the text in the current language. The English text is the key; the Polish dictionary (dictionary.ts)
// must have every key (TypeScript checks it), so a missing translation fails the type check.
// Parameters: t('{count} offer|{count} offers', { count: 3 }) – "|" separates plural forms (see plural.ts).
import { dictionary, type TextKey } from '@/shared/translations/dictionary';
import { getLanguage, type Language } from '@/shared/translations/language';
import { hasPluralForms, pluralForm } from '@/shared/translations/plural';

export type TextParams = Record<string, string | number>;

const isNumber = (value: unknown): value is number => typeof value === 'number';

function textIn(language: Language, key: TextKey): string {
	return language === 'pl' ? dictionary[key] : key;
}

function fill(text: string, params: TextParams): string {
	return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole));
}

export function t(key: TextKey, params: TextParams = {}): string {
	const language = getLanguage();
	const raw = textIn(language, key);
	const count = params.count;
	const text = hasPluralForms(raw) && isNumber(count) ? pluralForm(raw, language, count) : raw;
	return fill(text, params);
}

const isTextKey = (text: string): text is TextKey => Object.hasOwn(dictionary, text);

/** A label that comes with the data (e.g. the backend's English contract names): translated when the dictionary has it. */
export const label = (text: string): string => (isTextKey(text) ? t(text) : text);
