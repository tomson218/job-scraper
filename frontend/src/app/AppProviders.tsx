// Providery wspólne dla aplikacji i testów (React Query, podpowiedzi, potwierdzenia, powiadomienia).
import type { ReactNode } from "react";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { ConfirmProvider } from "@/shared/components/Confirm";
import { Toaster } from "@/shared/components/ui/sonner";
import { TooltipProvider } from "@/shared/components/ui/tooltip";

export function AppProviders({ client, children }: { client: QueryClient; children: ReactNode }) {
  return (
    <QueryClientProvider client={client}>
      <TooltipProvider delayDuration={300}>
        <ConfirmProvider>{children}</ConfirmProvider>
      </TooltipProvider>
      {/* na górze – na dole ekranu jest pasek akcji na zaznaczonych ofertach */}
      <Toaster position="top-center" />
    </QueryClientProvider>
  );
}
