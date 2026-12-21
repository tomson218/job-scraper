import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest';
import { resetLanguage } from '@/shared/translations/language';
import { resetDb } from '@/test/mockDb';
import { server } from '@/test/server';

// --- browser APIs missing in jsdom but used by Radix components (shadcn/ui)
class ResizeObserverStub {
	observe() {}
	unobserve() {}
	disconnect() {}
}
globalThis.ResizeObserver ??= ResizeObserverStub as unknown as typeof ResizeObserver;
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.setPointerCapture ??= () => {}; // sonner (notifications with the "Cofnij" button)
Element.prototype.scrollIntoView ??= () => {};
window.matchMedia ??= ((query: string) => ({
	matches: false,
	media: query,
	onchange: null,
	addListener() {},
	removeListener() {},
	addEventListener() {},
	removeEventListener() {},
	dispatchEvent: () => false,
})) as typeof window.matchMedia;

// findBy… / waitFor: every view first asks /auth/me (the login guard) and only then loads its data,
// so under a parallel run the default 1 s is sometimes too little
configure({ asyncUtilTimeout: 3000 });

// --- backend mock: every unhandled request fails the test (nothing goes out to the network)
beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
beforeEach(() => {
	resetDb();
	localStorage.clear();
	resetLanguage();
});
afterEach(() => {
	cleanup();
	server.resetHandlers();
});
afterAll(() => server.close());
