// Rendering in tests with the same providers as the app (main.tsx) and a fresh QueryClient per test.
import type { ReactElement, ReactNode } from 'react';
import { QueryClient } from '@tanstack/react-query';
import { render, renderHook, screen, type RenderOptions } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router';
import { AppProviders } from '@/app/AppProviders';
import { routes } from '@/app/routes';

export function createTestQueryClient() {
	return new QueryClient({
		defaultOptions: {
			queries: { retry: false, gcTime: Infinity, staleTime: 0 },
			mutations: { retry: false },
		},
	});
}

/** The whole app (routes from app/routes.tsx) at the given address, e.g. "/offers/active?page=2". */
export function renderRoute(path: string, { client = createTestQueryClient() }: { client?: QueryClient } = {}) {
	const router = createMemoryRouter(routes, { initialEntries: [path] });
	const utils = render(
		<AppProviders client={client}>
			<RouterProvider router={router} />
		</AppProviders>,
	);
	/** current address (path + query) – to check what went into the URL */
	const location = () => `${router.state.location.pathname}${router.state.location.search}`;
	return { user: userEvent.setup(), client, router, location, ...utils };
}

/** A single component with providers (no routes). */
export function renderWithProviders(
	ui: ReactElement,
	options?: RenderOptions & { client?: QueryClient; path?: string },
) {
	const client = options?.client ?? createTestQueryClient();
	const Wrapper = ({ children }: { children: ReactNode }) => (
		<AppProviders client={client}>
			<MemoryRouter initialEntries={[options?.path ?? '/']}>{children}</MemoryRouter>
		</AppProviders>
	);
	return { user: userEvent.setup(), client, ...render(ui, { wrapper: Wrapper, ...options }) };
}

/** A TanStack Query hook (useQuery / useMutation) with its own QueryClient – for API layer tests. */
export function renderQueryHook<Result>(
	hook: () => Result,
	{ client = createTestQueryClient() }: { client?: QueryClient } = {},
) {
	const wrapper = ({ children }: { children: ReactNode }) => <AppProviders client={client}>{children}</AppProviders>;
	return { client, ...renderHook(hook, { wrapper }) };
}

/** Waits until the offer list renders (first queries done). */
export const waitForOffers = (company = 'Alfa') => screen.findByText(company);

/** Picks `option` in the shadcn Select (OptionSelect) named `label`: opens it and clicks the option. */
export async function chooseOption(user: ReturnType<typeof userEvent.setup>, label: string, option: string) {
	await user.click(screen.getByRole('combobox', { name: label }));
	await user.click(await screen.findByRole('option', { name: option }));
}
