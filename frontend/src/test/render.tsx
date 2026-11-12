// Renderowanie w testach z tymi samymi providerami co aplikacja (main.tsx) i świeżym QueryClient na test.
import type { ReactElement, ReactNode } from "react";
import { QueryClient } from "@tanstack/react-query";
import { render, renderHook, screen, type RenderOptions } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, MemoryRouter, RouterProvider } from "react-router";
import { AppProviders } from "@/app/AppProviders";
import { routes } from "@/app/routes";

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: 0 },
      mutations: { retry: false },
    },
  });
}

/** Cała aplikacja (trasy z app/routes.tsx) pod podanym adresem, np. "/offers/active?page=2". */
export function renderRoute(path: string, { client = createTestQueryClient() }: { client?: QueryClient } = {}) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const utils = render(<AppProviders client={client}><RouterProvider router={router} /></AppProviders>);
  /** bieżący adres (ścieżka + query) – do sprawdzania, co trafiło do URL */
  const location = () => `${router.state.location.pathname}${router.state.location.search}`;
  return { user: userEvent.setup(), client, router, location, ...utils };
}

/** Pojedynczy komponent z providerami (bez tras). */
export function renderWithProviders(ui: ReactElement, options?: RenderOptions & { client?: QueryClient; path?: string }) {
  const client = options?.client ?? createTestQueryClient();
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <AppProviders client={client}><MemoryRouter initialEntries={[options?.path ?? "/"]}>{children}</MemoryRouter></AppProviders>
  );
  return { user: userEvent.setup(), client, ...render(ui, { wrapper: Wrapper, ...options }) };
}

/** Hook TanStack Query (useQuery / useMutation) z własnym QueryClient – do testów warstwy API. */
export function renderQueryHook<Result>(hook: () => Result, { client = createTestQueryClient() }: { client?: QueryClient } = {}) {
  const wrapper = ({ children }: { children: ReactNode }) => <AppProviders client={client}>{children}</AppProviders>;
  return { client, ...renderHook(hook, { wrapper }) };
}

/** Czeka, aż lista ofert się wyrenderuje (pierwsze zapytania gotowe). */
export const waitForOffers = (company = "Alfa") => screen.findByText(company);
