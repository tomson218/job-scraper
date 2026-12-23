// Which plural form a number takes. Forms in a text are separated with "|":
// English "one|other" ("1 offer|2 offers"), Polish "one|few|many" ("1 oferta|2 oferty|5 ofert").
import type { Language } from '@/shared/translations/language';

const isOne = (n: number) => n === 1;
/** 2–4, 22–24, 32–34… but not 12–14 */
const isPolishFew = (n: number) => [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100);

function formIndex(language: Language, n: number): number {
	if (isOne(n)) return 0;
	if (language === 'en') return 1;
	return isPolishFew(n) ? 1 : 2;
}

/** The form for `n` (the last one when the text has fewer forms). */
export function pluralForm(text: string, language: Language, n: number): string {
	const forms = text.split('|');
	return forms[Math.min(formIndex(language, n), forms.length - 1)];
}

/** Texts with plural forms are those containing "|". */
export const hasPluralForms = (text: string) => text.includes('|');
