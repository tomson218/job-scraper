import { act } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useFetchMatchingUids } from "@/features/offers/api/queries/useMatchingUids";
import { DEFAULT_FILTERS } from "@/features/offers/filters/model";
import { makeOffer } from "@/test/fixtures";
import { renderQueryHook } from "@/test/render";
import { db, requests } from "@/test/server";

describe("useFetchMatchingUids (GET /api/offers/uids)", () => {
  it("zwraca uid WSZYSTKICH pasujących ofert, z filtrami w parametrach", async () => {
    db.offers = Array.from({ length: 400 }, (_, i) => makeOffer({ uid: `u${i}`, status: i < 300 ? "new" : "hidden" }));
    const { result } = renderQueryHook(() => useFetchMatchingUids());
    let res!: Awaited<ReturnType<ReturnType<typeof useFetchMatchingUids>>>;
    await act(async () => { res = await result.current({ ...DEFAULT_FILTERS, status: "active", q: "sql" }); });
    expect(res.total).toBe(300);
    expect(res.uids).toHaveLength(300);
    const sp = requests.at(-1)!.url.searchParams;
    expect(sp.get("status")).toBe("active");
    expect(sp.get("q")).toBe("sql");
  });

  it("każde wywołanie pyta serwer od nowa (staleTime 0 – statusy mogły się zmienić)", async () => {
    const { result } = renderQueryHook(() => useFetchMatchingUids());
    await act(() => result.current(DEFAULT_FILTERS));
    db.offers = db.offers.slice(0, 1);
    let res!: { total: number };
    await act(async () => { res = await result.current(DEFAULT_FILTERS); });
    expect(res.total).toBe(1);
    expect(requests.filter((r) => r.url.pathname.endsWith("/offers/uids"))).toHaveLength(2);
  });
});
