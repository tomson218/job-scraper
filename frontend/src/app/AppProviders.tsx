// Providers shared by the app and tests (React Query, session expiry, tooltips, confirmations, notifications).
import type { ReactNode } from 'react';
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { SessionExpiryListener } from '@/features/auth/components/SessionExpiryListener';
import { ConfirmProvider } from '@/shared/components/Confirm';
import { Toaster } from '@/shared/components/ui/sonner';
import { TooltipProvider } from '@/shared/components/ui/tooltip';

export function AppProviders({ client, children }: { client: QueryClient; children: ReactNode }) {
	return (
		<QueryClientProvider client={client}>
			<SessionExpiryListener />
			<TooltipProvider delayDuration={300}>
				<ConfirmProvider>{children}</ConfirmProvider>
			</TooltipProvider>
			{/* at the top – the bottom of the screen holds the action bar for selected offers */}
			<Toaster position='top-center' />
		</QueryClientProvider>
	);
}
