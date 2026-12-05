/** "2 (50%)" – the count and its share of all applications. */
export function countWithShare(count: number, total: number): string {
	if (total === 0) return `${count}`;
	const share = Math.round((count * 100) / total);
	return `${count} (${share}%)`;
}
