/** Where an item of a wrapping row sits (px, relative to the row) and whether it counts as an option. */
export interface RowItem {
	top: number;
	bottom: number;
	/** separators and the like take space but are not counted in "+N more" */
	isOption: boolean;
}

export interface RowClamp {
	/** how many options start below the allowed lines */
	hiddenCount: number;
	/** index of the first item below the allowed lines (-1 = everything fits) */
	firstHidden: number;
	/** height that shows exactly the allowed lines */
	height: number;
}

interface Lines {
	numbers: number[];
	bottom: number;
}

const hasSize = (item: RowItem) => item.bottom > item.top;
// items in one line are centred, so they start at slightly different heights – a new line starts below the last one
const startsBelow = (item: RowItem, lineBottom: number) => item.top >= lineBottom - 1;
const isFirst = (lines: Lines) => lines.numbers.length === 0;

const nextLine = (lines: Lines, item: RowItem): Lines => {
	const current = lines.numbers.at(-1) ?? 0;
	if (isFirst(lines)) return { numbers: [0], bottom: item.bottom };
	if (!hasSize(item)) return { numbers: [...lines.numbers, current], bottom: lines.bottom };
	if (startsBelow(item, lines.bottom)) return { numbers: [...lines.numbers, current + 1], bottom: item.bottom };
	return { numbers: [...lines.numbers, current], bottom: Math.max(lines.bottom, item.bottom) };
};

/** The line (0, 1, 2…) of every item of a flex-wrap row, in document order. */
export const lineNumbers = (items: RowItem[]): number[] =>
	items.reduce<Lines>(nextLine, { numbers: [], bottom: 0 }).numbers;

/** What to hide to show only the first `lines` lines of a wrapping row. */
export function clampRow(items: RowItem[], lines: number): RowClamp {
	const numbers = lineNumbers(items);
	const firstHidden = numbers.findIndex(line => line >= lines);
	if (firstHidden < 0) return { hiddenCount: 0, firstHidden, height: 0 };
	const shown = items.slice(0, firstHidden);
	return {
		hiddenCount: items.slice(firstHidden).filter(item => item.isOption).length,
		firstHidden,
		height: Math.max(0, ...shown.map(item => item.bottom)),
	};
}
