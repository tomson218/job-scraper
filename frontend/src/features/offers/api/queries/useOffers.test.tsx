import { waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { offerKeys } from "@/features/offers/api/keys";
import { offersQueryOptions, useOffers } from "@/features/offers/api/queries/useOffers";
import { DEFAULT_FILTERS } from "@/features/offers/filters/model";
import type { Filters, Paging } from "@/features/offers/types";
import { ApiError } from "@/shared/lib/http";
import { makeOffer } from "@/test/fixtures";
import { renderQueryHook } from "@/test/render";
import { api, db, server } from "@/test/server";

const all: Filters = { ...DEFAULT_FILTERS, status: "all" };
const listQueries = (client: ReturnType<typeof renderQueryHook>["client"]) =>
  client.getQueryCache().findAll({ queryKey: offerKeys.lists() });

describe("useOffers – strona ofert (TanStack Query)", () => {
  it("zwraca stronę pasującą do filtrów i numeru strony", async () => {
    db.offers = Array.from({ length: 7 }, (_, i) => makeOffer({ uid: `p${i}`, source: "pracuj" }))
      .concat(makeOffer({ uid: "j0", source: "justjoin" }));
    const { result } = renderQueryHook(() => useOffers({ ...all, sources: ["pracuj"] }, { page: 2, size: 3 }));

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data!.offers.map((o) => o.uid)).toEqual(["p3", "p4", "p5"]);
    expect(result.current.data!.total).toBe(7); // wszystkie pasujące, nie tylko strona
  });

  it("dane trafiają do cache pod kluczem z filtrami i stroną (każda kombinacja osobno)", async () => {
    const paging: Paging = { page: 1, size: 2 };
    const { result, client } = renderQueryHook(() => useOffers(all, paging));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(client.getQueryData(offersQueryOptions(all, paging).queryKey)).toBe(result.current.data);
    expect(client.getQueryData(offersQueryOptions(all, { page: 2, size: 2 }).queryKey)).toBeUndefined();
  });

  it("przy zmianie strony pokazuje poprzednią, dopóki nie przyjdzie nowa (keepPreviousData)", async () => {
    db.offers = Array.from({ length: 4 }, (_, i) => makeOffer({ uid: `u${i}` }));
    let paging: Paging = { page: 1, size: 2 };
    const { result, rerender } = renderQueryHook(() => useOffers(all, paging));
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    paging = { page: 2, size: 2 };
    rerender();
    expect(result.current.isPlaceholderData).toBe(true);
    expect(result.current.data!.offers.map((o) => o.uid)).toEqual(["u0", "u1"]);
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));
    expect(result.current.data!.offers.map((o) => o.uid)).toEqual(["u2", "u3"]);
  });

  it("powrót na odwiedzoną stronę bierze dane z cache (bez ponownego pobierania, gdy świeże)", async () => {
    let paging: Paging = { page: 1, size: 2 };
    const { result, rerender, client } = renderQueryHook(() => useOffers(all, paging));
    client.setDefaultOptions({ queries: { staleTime: Infinity, retry: false } });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    paging = { page: 2, size: 2 };
    rerender();
    await waitFor(() => expect(result.current.isPlaceholderData).toBe(false));

    const page1 = client.getQueryState(offersQueryOptions(all, { page: 1, size: 2 }).queryKey)!;
    paging = { page: 1, size: 2 };
    rerender();
    expect(result.current.isFetching).toBe(false);
    expect(client.getQueryState(offersQueryOptions(all, { page: 1, size: 2 }).queryKey)!.dataUpdateCount).toBe(page1.dataUpdateCount);
    expect(listQueries(client)).toHaveLength(2);
  });

  it("błąd serwera -> query.error to ApiError z komunikatem z pola `error`", async () => {
    server.use(http.get(api("/offers"), () => HttpResponse.json({ error: "baza zablokowana" }, { status: 500 })));
    const { result } = renderQueryHook(() => useOffers(DEFAULT_FILTERS, { page: 1, size: 150 }));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(ApiError);
    expect(result.current.error).toMatchObject({ message: "baza zablokowana", status: 500 });
  });
});
