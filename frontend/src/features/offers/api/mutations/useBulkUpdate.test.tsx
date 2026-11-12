import { act, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { metaKeys } from "@/features/meta/api/keys";
import { offerKeys } from "@/features/offers/api/keys";
import { useBulkUpdate } from "@/features/offers/api/mutations/useBulkUpdate";
import { makeMeta } from "@/test/fixtures";
import { createTestQueryClient, renderQueryHook } from "@/test/render";
import { api, db, requests, server } from "@/test/server";

describe("useBulkUpdate (POST /api/offers/bulk)", () => {
  it("przenosi wiele ofert do sekcji i unieważnia listy ofert oraz meta", async () => {
    const client = createTestQueryClient();
    client.setQueryData(metaKeys.all, makeMeta());
    client.setQueryData(offerKeys.list("status=active"), { offers: [], total: 0 });
    const { result } = renderQueryHook(() => useBulkUpdate(), { client });

    let res!: { updated: number };
    await act(async () => { res = await result.current.mutateAsync({ uids: ["a", "b"], status: "hidden" }); });
    expect(res).toEqual({ updated: 2 });
    expect(requests).toContainEqual(expect.objectContaining({ method: "POST", body: { uids: ["a", "b"], status: "hidden" } }));
    expect(db.offers.filter((o) => o.status === "hidden").map((o) => o.uid)).toEqual(["a", "b"]);
    expect(client.getQueryState(metaKeys.all)?.isInvalidated).toBe(true);
    expect(client.getQueryState(offerKeys.list("status=active"))?.isInvalidated).toBe(true);
  });

  it("błąd walidacji z backendu trafia do mutation.error", async () => {
    server.use(http.post(api("/offers/bulk"), () => HttpResponse.json({ error: "zły status" }, { status: 400 })));
    const { result } = renderQueryHook(() => useBulkUpdate());
    act(() => result.current.mutate({ uids: ["a"] }));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ message: "zły status", status: 400 });
  });
});
