import { act, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useStartScrape } from "@/features/jobs/api/mutations/useStartScrape";
import { useStopJob } from "@/features/jobs/api/mutations/useStopJob";
import { useJobStatus } from "@/features/jobs/api/queries/useJobStatus";
import { renderQueryHook } from "@/test/render";

describe("useStopJob – zatrzymanie zadania (TanStack Query)", () => {
  it("po zatrzymaniu odpytywany status pokazuje, że zadanie już nie trwa", async () => {
    const { result } = renderQueryHook(() => ({ status: useJobStatus(), start: useStartScrape(), stop: useStopJob() }));
    await act(() => result.current.start.mutateAsync({ only: ["a", "b", "c", "d", "e"] }));
    await waitFor(() => expect(result.current.start.isSuccess).toBe(true)); // stan mutacji dociera do hooka asynchronicznie
    expect(result.current.status.data?.running).toBe(true);

    await act(() => result.current.stop.mutateAsync());
    await waitFor(() => expect(result.current.stop.isSuccess).toBe(true)); // stan mutacji dociera do hooka asynchronicznie
    expect(result.current.stop.data).toEqual({ stopping: true });
    await waitFor(() => expect(result.current.status.data?.running).toBe(false), { timeout: 3000 });
  });
});
