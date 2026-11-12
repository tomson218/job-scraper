import { waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { POLL_MS, useJobStatus } from "@/features/jobs/api/queries/useJobStatus";
import { idleJob } from "@/test/fixtures";
import { renderQueryHook } from "@/test/render";
import { api, server } from "@/test/server";

describe("useJobStatus (GET /api/scrape/status)", () => {
  it("odpytuje co POLL_MS, dopóki zadanie trwa, i przestaje po jego końcu", async () => {
    let calls = 0;
    server.use(http.get(api("/scrape/status"), () => {
      calls += 1;
      return HttpResponse.json(calls < 3 ? { ...idleJob, running: true, done: calls, total: 3 } : idleJob);
    }));
    const { result } = renderQueryHook(() => useJobStatus());
    await waitFor(() => expect(result.current.data?.running).toBe(true));
    await waitFor(() => expect(result.current.data?.running).toBe(false), { timeout: POLL_MS * 3 + 1000 });
    expect(calls).toBe(3);
    await new Promise((r) => setTimeout(r, POLL_MS + 200));
    expect(calls).toBe(3); // bezczynne zadanie – bez odpytywania
  });

  it("bezczynne zadanie od początku -> jedno zapytanie", async () => {
    let calls = 0;
    server.use(http.get(api("/scrape/status"), () => { calls += 1; return HttpResponse.json(idleJob); }));
    const { result } = renderQueryHook(() => useJobStatus());
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    await new Promise((r) => setTimeout(r, POLL_MS + 200));
    expect(calls).toBe(1);
  });
});
