import { act, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { metaKeys } from "@/features/meta/api/keys";
import { useBulkUpdate } from "@/features/offers/api/mutations/useBulkUpdate";
import { useOffers } from "@/features/offers/api/queries/useOffers";
import { DEFAULT_FILTERS } from "@/features/offers/filters/model";
import { makeMeta } from "@/test/fixtures";
import { createTestQueryClient, renderQueryHook } from "@/test/render";

const paging = { page: 1, size: 150 };

describe("useBulkUpdate – przeniesienie wielu ofert (TanStack Query)", () => {
  it("po przeniesieniu do „Ukryte” zamontowane listy same się odświeżają", async () => {
    const client = createTestQueryClient();
    client.setQueryData(metaKeys.all, makeMeta());
    const { result } = renderQueryHook(() => ({
      active: useOffers({ ...DEFAULT_FILTERS, status: "active" }, paging),
      hidden: useOffers({ ...DEFAULT_FILTERS, status: "hidden" }, paging),
      bulk: useBulkUpdate(),
    }), { client });
    await waitFor(() => expect(result.current.active.isSuccess && result.current.hidden.isSuccess).toBe(true));
    expect(result.current.hidden.data!.total).toBe(0);

    await act(() => result.current.bulk.mutateAsync({ uids: ["a", "b"], status: "hidden" }));
    await waitFor(() => expect(result.current.bulk.isSuccess).toBe(true)); // stan mutacji dociera do hooka asynchronicznie
    expect(result.current.bulk.data).toEqual({ updated: 2 });
    expect(result.current.bulk.variables).toEqual({ uids: ["a", "b"], status: "hidden" });
    await waitFor(() => expect(result.current.hidden.data!.offers.map((o) => o.uid)).toEqual(["a", "b"]));
    expect(result.current.active.data!.offers.map((o) => o.uid)).toEqual(["c"]);
    expect(client.getQueryState(metaKeys.all)?.isInvalidated).toBe(true);
  });

  it("gwiazdka dla wielu ofert naraz", async () => {
    const { result } = renderQueryHook(() => ({
      starred: useOffers({ ...DEFAULT_FILTERS, status: "starred" }, paging),
      bulk: useBulkUpdate(),
    }));
    await waitFor(() => expect(result.current.starred.data?.total).toBe(1));
    await act(() => result.current.bulk.mutateAsync({ uids: ["a", "c"], starred: 1 }));
    await waitFor(() => expect(result.current.bulk.isSuccess).toBe(true)); // stan mutacji dociera do hooka asynchronicznie
    await waitFor(() => expect(result.current.starred.data?.total).toBe(3));
  });

  it("błąd walidacji z backendu trafia do mutation.error", async () => {
    const { result } = renderQueryHook(() => useBulkUpdate());
    act(() => result.current.mutate({ uids: ["a"] }));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ message: "podaj status albo starred", status: 400 });
  });
});
