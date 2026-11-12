import { act } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { offerKeys } from "@/features/offers/api/keys";
import { useMarkSeen } from "@/features/offers/api/mutations/useMarkSeen";
import { createTestQueryClient, renderQueryHook } from "@/test/render";
import { requests } from "@/test/server";

describe("useMarkSeen (POST /api/seen)", () => {
  it("oznacza wszystko jako przejrzane i unieważnia licznik „Nowe”", async () => {
    const client = createTestQueryClient();
    client.setQueryData(offerKeys.freshCount(), { offers: [], total: 26 });
    const { result } = renderQueryHook(() => useMarkSeen(), { client });
    await act(() => result.current.mutateAsync());
    expect(requests).toContainEqual(expect.objectContaining({ method: "POST" }));
    expect(requests.at(-1)!.url.pathname).toBe("/api/seen");
    expect(client.getQueryState(offerKeys.freshCount())?.isInvalidated).toBe(true);
  });
});
