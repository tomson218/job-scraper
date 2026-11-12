import { act } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { jobKeys } from "@/features/jobs/api/keys";
import { useStartScrape } from "@/features/jobs/api/mutations/useStartScrape";
import type { JobStatus } from "@/features/jobs/types";
import { idleJob } from "@/test/fixtures";
import { renderQueryHook } from "@/test/render";
import { api, requests, server } from "@/test/server";

describe("useStartScrape (POST /api/scrape)", () => {
  it("startuje pobieranie i wpisuje status do cache (running=true włącza odpytywanie)", async () => {
    const { result, client } = renderQueryHook(() => useStartScrape());
    let res!: { started: boolean };
    await act(async () => { res = await result.current.mutateAsync({ only: ["justjoin"] }); });
    expect(res.started).toBe(true);
    expect(requests).toContainEqual(expect.objectContaining({ method: "POST", body: { only: ["justjoin"] } }));
    const cached = client.getQueryData<JobStatus>(jobKeys.status)!;
    expect(cached.running).toBe(true);
    expect(cached).not.toHaveProperty("started"); // w statusie `started` to znacznik czasu, nie boolean
  });

  it("bez argumentu wysyła pusty obiekt; started=false, gdy trwa inne zadanie", async () => {
    server.use(http.post(api("/scrape"), () => HttpResponse.json({ ...idleJob, running: true, started: false })));
    const { result } = renderQueryHook(() => useStartScrape());
    let res!: { started: boolean; running: boolean };
    await act(async () => { res = await result.current.mutateAsync(undefined); });
    expect(requests.at(-1)!.body).toEqual({});
    expect(res).toMatchObject({ started: false, running: true });
  });
});
