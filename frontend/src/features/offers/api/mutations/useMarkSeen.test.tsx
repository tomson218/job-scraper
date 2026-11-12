import { act, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useMarkSeen } from "@/features/offers/api/mutations/useMarkSeen";
import { useFreshCount } from "@/features/offers/api/queries/useFreshCount";
import { renderQueryHook } from "@/test/render";

describe("useMarkSeen – „Oznacz jako przejrzane” (TanStack Query)", () => {
  it("licznik „Nowe” odświeża się sam i spada do zera", async () => {
    const { result } = renderQueryHook(() => ({ fresh: useFreshCount(), seen: useMarkSeen() }));
    await waitFor(() => expect(result.current.fresh.data).toBe(2));

    await act(() => result.current.seen.mutateAsync());
    await waitFor(() => expect(result.current.seen.isSuccess).toBe(true)); // stan mutacji dociera do hooka asynchronicznie
    expect(result.current.seen.data?.last_seen_at).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    await waitFor(() => expect(result.current.fresh.data).toBe(0));
  });
});
