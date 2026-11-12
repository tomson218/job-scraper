import { waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { useOffers } from "@/features/offers/api/queries/useOffers";
import { DEFAULT_FILTERS } from "@/features/offers/filters/model";
import type { Filters, Paging } from "@/features/offers/types";
import { ApiError } from "@/shared/lib/http";
import { makeOffer } from "@/test/fixtures";
import { renderQueryHook } from "@/test/render";
import { api, db, requests, server } from "@/test/server";

const lastOffersRequest = () => requests.filter((r) => r.url.pathname.endsWith("/offers")).at(-1)!.url.searchParams;

describe("useOffers (GET /api/offers)", () => {
  it("pobiera stronę dla filtrów: parametry filtrów + limit/offset z numeru strony", async () => {
    db.offers = Array.from({ length: 7 }, (_, i) => makeOffer({ uid: `u${i}` }));
    const filters: Filters = { ...DEFAULT_FILTERS, status: "all", q: "python", sources: ["justjoin", "pracuj"] };
    const { result } = renderQueryHook(() => useOffers(filters, { page: 2, size: 3 }));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data!.offers.map((o) => o.uid)).toEqual(["u3", "u4", "u5"]);
    expect(result.current.data!.total).toBe(7);
    expect(Object.fromEntries(lastOffersRequest())).toMatchObject({
      status: "all", q: "python", sources: "justjoin,pracuj", limit: "3", offset: "3",
    });
  });

  it("przy zmianie strony pokazuje poprzednią, dopóki nie przyjdzie nowa (keepPreviousData)", async () => {
    db.offers = Array.from({ length: 4 }, (_, i) => makeOffer({ uid: `u${i}` }));
    let paging: Paging = { page: 1, size: 2 };
    const { result, rerender } = renderQueryHook(() => useOffers({ ...DEFAULT_FILTERS, status: "all" }, paging));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    paging = { page: 2, size: 2 };
    rerender();
    expect(result.current.isPlaceholderData).toBe(true);
    expect(result.current.data!.offers.map((o) => o.uid)).toEqual(["u0", "u1"]);
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));
    expect(result.current.data!.offers.map((o) => o.uid)).toEqual(["u2", "u3"]);
  });

  it("strony są w cache osobno – powrót na stronę 1 nie pyta serwera, gdy dane są świeże", async () => {
    let paging: Paging = { page: 1, size: 2 };
    const { result, rerender, client } = renderQueryHook(() => useOffers({ ...DEFAULT_FILTERS, status: "all" }, paging));
    client.setDefaultOptions({ queries: { staleTime: Infinity, retry: false } });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    paging = { page: 2, size: 2 };
    rerender();
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));
    const before = requests.length;
    paging = { page: 1, size: 2 };
    rerender();
    expect(result.current.isPlaceholderData).toBe(false);
    expect(requests.length).toBe(before);
  });

  it("błąd serwera -> ApiError z komunikatem z pola `error`", async () => {
    server.use(http.get(api("/offers"), () => HttpResponse.json({ error: "baza zablokowana" }, { status: 500 })));
    const { result } = renderQueryHook(() => useOffers(DEFAULT_FILTERS, { page: 1, size: 150 }));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(ApiError);
    expect(result.current.error).toMatchObject({ message: "baza zablokowana", status: 500 });
  });
});
