import { waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { jobKeys } from "@/features/jobs/api/keys";
import { POLL_MS, useJobStatus } from "@/features/jobs/api/queries/useJobStatus";
import { idleJob } from "@/test/fixtures";
import { renderQueryHook } from "@/test/render";
import { db } from "@/test/server";

describe("useJobStatus – postęp zadania w tle (TanStack Query, refetchInterval)", () => {
  it("odpytuje co POLL_MS, dopóki zadanie trwa, i przestaje po jego końcu", async () => {
    db.job = { ...idleJob, running: true, done: 0, total: 3 };
    const { result, client } = renderQueryHook(() => useJobStatus());
    await waitFor(() => expect(result.current.data?.running).toBe(true));
    await waitFor(() => expect(result.current.data?.running).toBe(false), { timeout: POLL_MS * 4 });
    expect(result.current.data!.done).toBe(3);

    const updates = client.getQueryState(jobKeys.status)!.dataUpdateCount;
    expect(updates).toBe(3);
    await new Promise((r) => setTimeout(r, POLL_MS + 200));
    expect(client.getQueryState(jobKeys.status)!.dataUpdateCount).toBe(updates); // bezczynne – bez odpytywania
  });

  it("bezczynne zadanie od początku -> jeden odczyt", async () => {
    const { result, client } = renderQueryHook(() => useJobStatus());
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    await new Promise((r) => setTimeout(r, POLL_MS + 200));
    expect(client.getQueryState(jobKeys.status)!.dataUpdateCount).toBe(1);
  });
});
