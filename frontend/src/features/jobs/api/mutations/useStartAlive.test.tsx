import { act } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { jobKeys } from "@/features/jobs/api/keys";
import { MAX_ALIVE_UIDS, useStartAlive } from "@/features/jobs/api/mutations/useStartAlive";
import type { JobStatus } from "@/features/jobs/types";
import { renderQueryHook } from "@/test/render";
import { requests } from "@/test/server";

describe("useStartAlive (POST /api/alive)", () => {
  it("bez listy: sprawdza wszystkie „do sprawdzenia” (puste body)", async () => {
    const { result, client } = renderQueryHook(() => useStartAlive());
    await act(() => result.current.mutateAsync(undefined));
    expect(requests.at(-1)!.body).toEqual({});
    expect(client.getQueryData<JobStatus>(jobKeys.status)).toMatchObject({ running: true, phase: "alive" });
  });

  it(`z listą: wysyła najwyżej ${MAX_ALIVE_UIDS} uid (limit backendu)`, async () => {
    const { result } = renderQueryHook(() => useStartAlive());
    const uids = Array.from({ length: MAX_ALIVE_UIDS + 500 }, (_, i) => `u${i}`);
    await act(() => result.current.mutateAsync(uids));
    expect((requests.at(-1)!.body as { uids: string[] }).uids).toHaveLength(MAX_ALIVE_UIDS);
  });
});
