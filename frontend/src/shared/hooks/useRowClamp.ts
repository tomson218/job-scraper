import { useLayoutEffect, useState, type RefObject } from 'react';
import { clampRow, type RowItem } from '@/shared/common/rowClamp';

const isSeparator = (el: HTMLElement) => el.dataset.slot === 'separator';

const itemOf = (el: HTMLElement): RowItem => ({
	top: el.offsetTop,
	bottom: el.offsetTop + el.offsetHeight,
	isOption: !isSeparator(el),
});

/** Room for the focus ring of the chips in the last shown line. */
const RING = 3;

/**
 * Shows only the first `lines` lines of a wrapping row (the row must be `position: relative`); the items below are
 * cut off and made `inert` (out of the tab order and hidden from screen readers) until `open`.
 * Returns how many options do not fit (0 when everything fits or `enabled` is false).
 */
export function useRowClamp(
	ref: RefObject<HTMLElement | null>,
	{ lines, open, enabled }: { lines: number; open: boolean; enabled: boolean },
): number {
	const [hiddenCount, setHiddenCount] = useState(0);

	useLayoutEffect(() => {
		const row = ref.current;
		if (!row) return;
		let width = -1;
		const measure = () => {
			const items = Array.from(row.children) as HTMLElement[];
			row.style.maxHeight = '';
			row.style.overflow = '';
			items.forEach(item => (item.inert = false));
			if (!enabled) return setHiddenCount(0);
			const clamp = clampRow(items.map(itemOf), lines);
			setHiddenCount(clamp.hiddenCount);
			if (open || clamp.firstHidden < 0) return;
			row.style.maxHeight = `${clamp.height + RING}px`;
			row.style.overflow = 'hidden';
			items.slice(clamp.firstHidden).forEach(item => (item.inert = true));
		};
		// only a new width changes the lines; our own max-height must not trigger a new measurement
		const onResize = () => {
			if (row.clientWidth === width) return;
			width = row.clientWidth;
			measure();
		};
		measure();
		width = row.clientWidth;
		const observer = new ResizeObserver(onResize);
		observer.observe(row);
		return () => observer.disconnect();
	});

	return hiddenCount;
}
