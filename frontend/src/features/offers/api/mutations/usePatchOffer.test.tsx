import { act, waitFor } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { metaKeys } from "@/features/meta/api/keys";
import { usePatchOffer } from "@/features/offers/api/mutations/usePatchOffer";
import { useOffers } from "@/features/offers/api/queries/useOffers";
import { DEFAULT_FILTERS } from "@/features/offers/filters/model";
import type { Filters, Paging } from "@/features/offers/types";
import { makeMeta } from "@/test/fixtures";
import { createTestQueryClient, renderQueryHook } from "@/test/render";
import { api, server } from "@/test/server";

const filters: Filters = { ...DEFAULT_FILTERS, status: "active" };
const paging: Paging = { page: 1, size: 150 };

/** Lista (useOffers) i mutacja (usePatchOffer) na tym samym QueryClient – jak w OfferList. */
async function setup() {
  const client = createTestQueryClient();
  client.setQueryData(metaKeys.all, makeMeta());
  const hook = renderQueryHook(() => ({ list: useOffers(filters, paging), patch: usePatchOffer(filters, paging) }), { client });
  await waitFor(() => expect(hook.result.current.list.isSuccess).toBe(true));
  const uids = () => hook.result.current.list.data!.offers.map((o) => o.uid);
  const offer = (uid: string) => hook.result.current.list.data!.offers.find((o) => o.uid === uid);
  return { ...hook, client, uids, offer };
}

describe("usePatchOffer – zmiana jednej oferty (TanStack Query)", () => {
  it("lista zmienia się od razu (optymistycznie), zanim serwer odpowie", async () => {
    server.use(http.patch(api("/offers/:uid"), async () => { await delay(100); return HttpResponse.json({ ok: true }); }));
    const { result, offer } = await setup();
    act(() => result.current.patch.mutate({ uid: "a", patch: { starred: 1 } }));

    await waitFor(() => expect(offer("a")?.starred).toBe(1));
    expect(result.current.patch.isPending).toBe(true);
    expect(result.current.patch.variables).toEqual({ uid: "a", patch: { starred: 1 } });
    await waitFor(() => expect(result.current.patch.data).toEqual({ ok: true }));
  });

  it("oferta, która przestaje pasować do zakładki, znika ze strony, a total maleje", async () => {
    const { result, uids } = await setup();
    expect(uids()).toEqual(["a", "b", "c"]);
    act(() => result.current.patch.mutate({ uid: "b", patch: { status: "rejected" } }));
    await waitFor(() => expect(uids()).toEqual(["a", "c"]));
    expect(result.current.list.data!.total).toBe(2);
  });

  it("po zapisie lista pobiera się na nowo (stan z serwera), a liczniki zakładek są unieważnione", async () => {
    const { result, client, offer } = await setup();
    const fetchedAt = result.current.list.dataUpdatedAt;
    await act(() => result.current.patch.mutateAsync({ uid: "a", patch: { status: "interesting" } }));
    await waitFor(() => expect(result.current.patch.isSuccess).toBe(true)); // stan mutacji dociera do hooka asynchronicznie
    await waitFor(() => expect(result.current.list.dataUpdatedAt).toBeGreaterThan(fetchedAt)); // refetch po onSettled
    expect(offer("a")?.status).toBe("interesting");
    expect(client.getQueryState(metaKeys.all)?.isInvalidated).toBe(true);
  });

  it("błąd serwera: zmiana się cofa, a mutation.error ma komunikat", async () => {
    server.use(http.patch(api("/offers/:uid"), () => HttpResponse.json({ error: "dysk pełny" }, { status: 500 })));
    const { result, uids } = await setup();
    act(() => result.current.patch.mutate({ uid: "b", patch: { status: "hidden" } }));
    await waitFor(() => expect(result.current.patch.isError).toBe(true));
    expect(result.current.patch.error?.message).toBe("dysk pełny");
    expect(uids()).toEqual(["a", "b", "c"]);
    expect(result.current.list.data!.total).toBe(3);
  });
});
