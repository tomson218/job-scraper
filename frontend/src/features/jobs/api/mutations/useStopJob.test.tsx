import { act } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { useStopJob } from "@/features/jobs/api/mutations/useStopJob";
import { renderQueryHook } from "@/test/render";
import { api, server } from "@/test/server";

describe("useStopJob (POST /api/scrape/stop)", () => {
  it("prosi o zatrzymanie zadania", async () => {
    server.use(http.post(api("/scrape/stop"), () => HttpResponse.json({ stopping: true })));
    const { result } = renderQueryHook(() => useStopJob());
    let res!: { stopping: boolean };
    await act(async () => { res = await result.current.mutateAsync(); });
    expect(res).toEqual({ stopping: true });
  });
});
