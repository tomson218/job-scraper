// Backend mock (MSW) – behaves like the real API (filters, paginates, remembers changes),
// so tests check the RESULT (TanStack Query data, cache, what is on screen), not raw HTTP requests.
// A single test can override the behaviour (e.g. a server error) with server.use(...).
import { setupServer } from 'msw/node';
import { authHandlers } from '@/test/mock/authHandlers';
import { cvHandlers } from '@/test/mock/cvHandlers';
import { googleHandlers } from '@/test/mock/googleHandlers';
import { jobHandlers } from '@/test/mock/jobHandlers';
import { offerHandlers } from '@/test/mock/offerHandlers';
import { ruleHandlers } from '@/test/mock/ruleHandlers';
import { sectionHandlers } from '@/test/mock/sectionHandlers';
import { settingsHandlers } from '@/test/mock/settingsHandlers';

// Its state (db, resetDb) is in @/test/mockDb, every area's endpoints in @/test/mock/.
export const handlers = [
	...authHandlers,
	...settingsHandlers,
	...offerHandlers,
	...ruleHandlers,
	...sectionHandlers,
	...cvHandlers,
	...jobHandlers,
	...googleHandlers,
];

export const server = setupServer(...handlers);
