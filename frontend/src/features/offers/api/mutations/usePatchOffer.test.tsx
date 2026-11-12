import { act, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { metaKeys } from "@/features/meta/api/keys";
import { usePatchOffer } from "@/features/offers/api/mutations/usePatchOffer";
import { offersQueryOptions } from "@/features/offers/api/queries/useOffers";
import { DEFAULT_FILTERS } from "@/features/offers/filters/model";
import type { Filters, OffersPage, Paging } from "@/features/offers/types";
import { makeMeta, makeOffer } from "@/test/fixtures";
import { createTestQueryClient, renderQueryHook } from "@/test/render";
import { api, requests, server } from "@/test/server";

const filters: Filters = { ...DEFAULT_FILTERS, status: "active" };
const paging: Paging = { page: 1, size: 150 };

/** Cache z bieżącą stroną listy – tak, jak po wyrenderowaniu OfferList. */
function setup() {
  const client = createTestQueryClient();
  const page: OffersPage = { offers: [makeOffer({ uid: "a" }), makeOffer({ uid: "b" })], total: 2 };
  client.setQueryData(offersQueryOptions(filters, paging).queryKey, page);
  client.setQueryData(metaKeys.all, makeMeta());
  const hook = renderQueryHook(() => usePatchOffer(filters, paging), { client });
  const cached = () => client.getQueryData<OffersPage>(offersQueryOptions(filters, paging).queryKey)!;
  return { ...hook, cached };
}

describe("usePatchOffer (PATCH /api/offers/<uid>)", () => {
  it("wysyła zmianę i od razu aktualizuje ofertę na bieżącej stronie (optymistycznie)", async () => {
    server.use(http.patch(api("/offers/:uid"), async () => { await new Promise((r) => setTimeout(r, 50)); return HttpResponse.json({ ok: true }); }));
    const { result, cached } = setup();
    act(() => result.current.mutate({ uid: "a", patch: { starred: 1 } }));
    await waitFor(() => expect(cached().offers[0].starred).toBe(1)); // jeszcze przed odpowiedzią serwera
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(requests).toContainEqual(expect.objectContaining({ method: "PATCH", body: { starred: 1 } }));
    expect(requests.find((r) => r.method === "PATCH")!.url.pathname).toBe("/api/offers/a");
  });

  it("oferta, która przestaje pasować do zakładki, znika ze strony, a total maleje", async () => {
    const { result, cached } = setup();
    act(() => result.current.mutate({ uid: "b", patch: { status: "rejected" } }));
    await waitFor(() => expect(cached().offers.map((o) => o.uid)).toEqual(["a"]));
    expect(cached().total).toBe(1);
  });

  it("błąd serwera cofa zmianę (rollback do stanu sprzed kliknięcia)", async () => {
    server.use(http.patch(api("/offers/:uid"), () => HttpResponse.json({ error: "dysk pełny" }, { status: 500 })));
    const { result, cached } = setup();
    act(() => result.current.mutate({ uid: "b", patch: { status: "hidden" } }));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toBe("dysk pełny");
    expect(cached().offers.map((o) => o.uid)).toEqual(["a", "b"]);
    expect(cached().total).toBe(2);
  });

  it("po zapisie unieważnia meta (liczniki zakładek) i listy ofert", async () => {
    const { result, client } = setup();
    await act(() => result.current.mutateAsync({ uid: "a", patch: { status: "interesting" } }));
    expect(client.getQueryState(metaKeys.all)?.isInvalidated).toBe(true);
    expect(client.getQueryState(offersQueryOptions(filters, paging).queryKey)?.isInvalidated).toBe(true);
  });
});
