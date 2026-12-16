import { useSyncExternalStore } from 'react';

/** Below Tailwind's `md` breakpoint (48rem) – phones and narrow windows. */
export const NARROW_QUERY = '(width < 48rem)';

const subscribe = (onChange: () => void) => {
	const query = window.matchMedia(NARROW_QUERY);
	query.addEventListener('change', onChange);
	return () => query.removeEventListener('change', onChange);
};
const isNarrow = () => window.matchMedia(NARROW_QUERY).matches;

/** Whether the screen is narrow (re-renders when it crosses the breakpoint). */
export const useNarrowScreen = (): boolean => useSyncExternalStore(subscribe, isNarrow);
