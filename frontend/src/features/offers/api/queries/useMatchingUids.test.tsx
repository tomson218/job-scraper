import { act } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { matchingUidsQueryOptions, useFetchMatchingUids } from "@/features/offers/api/queries/useMatchingUids";
import { DEFAULT_FILTERS } from "@/features/offers/filters/model";
import type { Filters, MatchingUids } from "@/features/offers/types";
import { makeOffer } from "@/test/fixtures";
import { renderQueryHook } from "@/test/render";
import { db } from "@/test/server";

describe("useFetchMatchingUids – „zaznacz wszystkie pasujące” (TanStack Query)", () => {
  it("zwraca uid WSZYSTKICH pasujących ofert i zapisuje je w cache pod kluczem filtrów", async () => {
    db.offers = Array.from({ length: 400 }, (_, i) => makeOffer({ uid: `u${i}`, status: i < 300 ? "new" : "hidden" }));
    const filters: Filters = { ...DEFAULT_FILTERS, status: "active" };
    const { result, client } = renderQueryHook(() => useFetchMatchingUids());

    let res!: MatchingUids;
    await act(async () => { res = await result.current(filters); });
    expect(res.total).toBe(300);
    expect(res.uids).toHaveLength(300);
    expect(client.getQueryData(matchingUidsQueryOptions(filters).queryKey)).toEqual(res);
  });

  it("staleTime 0: każde wywołanie bierze aktualny stan (oferty mogły zmienić status)", async () => {
    const { result } = renderQueryHook(() => useFetchMatchingUids());
    let first!: MatchingUids, second!: MatchingUids;
    await act(async () => { first = await result.current(DEFAULT_FILTERS); });
    db.offers = db.offers.slice(0, 1);
    await act(async () => { second = await result.current(DEFAULT_FILTERS); });
    expect(first.total).toBe(3);
    expect(second.total).toBe(1);
  });
});
