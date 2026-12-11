// "1 offer", "2 offers" – a number with its noun in the right form (English plural: + "s").

/** `countOf(3, 'offer')` -> "3 offers"; `plural` for irregular nouns. */
export function countOf(n: number, noun: string, plural = `${noun}s`): string {
	return `${n} ${n === 1 ? noun : plural}`;
}
