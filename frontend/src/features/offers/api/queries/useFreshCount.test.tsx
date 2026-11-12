import { waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useFreshCount } from "@/features/offers/api/queries/useFreshCount";
import { makeOffer } from "@/test/fixtures";
import { renderQueryHook } from "@/test/render";
import { db, requests } from "@/test/server";

describe("useFreshCount (GET /api/offers?status=fresh&limit=1)", () => {
  it("zwraca liczbę nowych ofert (pole total), pobierając tylko jedną ofertę", async () => {
    db.offers = [makeOffer({ status: "new" }), makeOffer({ status: "new" }), makeOffer({ status: "applied" })];
    const { result } = renderQueryHook(() => useFreshCount());
    await waitFor(() => expect(result.current.data).toBe(2));
    const sp = requests.at(-1)!.url.searchParams;
    expect(sp.get("status")).toBe("fresh");
    expect(sp.get("limit")).toBe("1");
  });
});
