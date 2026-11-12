import { act, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { jobKeys } from "@/features/jobs/api/keys";
import { MAX_ALIVE_UIDS, useStartAlive } from "@/features/jobs/api/mutations/useStartAlive";
import type { JobStatus } from "@/features/jobs/types";
import { renderQueryHook } from "@/test/render";

describe("useStartAlive – sprawdzanie aktualności (TanStack Query)", () => {
  it("bez listy: sprawdza wszystkie oferty; status zadania trafia do cache", async () => {
    const { result, client } = renderQueryHook(() => useStartAlive());
    await act(() => result.current.mutateAsync(undefined));
    await waitFor(() => expect(result.current.isSuccess).toBe(true)); // stan mutacji dociera do hooka asynchronicznie
    expect(result.current.data).toMatchObject({ started: true, phase: "alive", total: 3 });
    expect(client.getQueryData<JobStatus>(jobKeys.status)).toMatchObject({ running: true, phase: "alive" });
  });

  it(`z listą: backend dostaje najwyżej ${MAX_ALIVE_UIDS} ofert (limit API)`, async () => {
    const { result } = renderQueryHook(() => useStartAlive());
    await act(() => result.current.mutateAsync(Array.from({ length: MAX_ALIVE_UIDS + 500 }, (_, i) => `u${i}`)));
    await waitFor(() => expect(result.current.isSuccess).toBe(true)); // stan mutacji dociera do hooka asynchronicznie
    expect(result.current.data?.total).toBe(MAX_ALIVE_UIDS);
  });
});
