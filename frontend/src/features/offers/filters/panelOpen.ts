// Whether the filter panel is open, remembered in the browser: closed by default, so the list starts near the top.
const KEY = 'jobs.filtersOpen';

export function readPanelOpen(): boolean {
	try {
		return localStorage.getItem(KEY) === '1';
	} catch {
		return false;
	}
}

export function storePanelOpen(open: boolean) {
	try {
		localStorage.setItem(KEY, open ? '1' : '0');
	} catch {
		/* private mode etc. */
	}
}
