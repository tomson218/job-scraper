import { act, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useStartScrape } from "@/features/jobs/api/mutations/useStartScrape";
import { POLL_MS, useJobStatus } from "@/features/jobs/api/queries/useJobStatus";
import { renderQueryHook } from "@/test/render";

describe("useStartScrape – start pobierania (TanStack Query)", () => {
  it("status z odpowiedzi trafia do cache, więc useJobStatus od razu widzi running=true i zaczyna odpytywać", async () => {
    const { result } = renderQueryHook(() => ({ status: useJobStatus(), start: useStartScrape() }));
    await waitFor(() => expect(result.current.status.data?.running).toBe(false));

    await act(() => result.current.start.mutateAsync({ only: ["justjoin"] }));
    await waitFor(() => expect(result.current.start.isSuccess).toBe(true)); // stan mutacji dociera do hooka asynchronicznie
    expect(result.current.start.data?.started).toBe(true);
    expect(result.current.status.data?.running).toBe(true);
    expect(result.current.status.data).not.toHaveProperty("started", true); // w statusie `started` to czas, nie boolean
    await waitFor(() => expect(result.current.status.data?.running).toBe(false), { timeout: POLL_MS * 3 });
  });

  it("drugi start w trakcie zadania -> started=false (trwa inne zadanie)", async () => {
    const { result } = renderQueryHook(() => useStartScrape());
    await act(() => result.current.mutateAsync(undefined));
    await waitFor(() => expect(result.current.isSuccess).toBe(true)); // stan mutacji dociera do hooka asynchronicznie
    await act(() => result.current.mutateAsync(undefined));
    await waitFor(() => expect(result.current.isSuccess).toBe(true)); // stan mutacji dociera do hooka asynchronicznie
    await waitFor(() => expect(result.current.data).toMatchObject({ started: false, running: true }));
  });
});
