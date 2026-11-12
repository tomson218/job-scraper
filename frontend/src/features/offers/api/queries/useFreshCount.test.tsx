import { waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { offerKeys } from "@/features/offers/api/keys";
import { useFreshCount } from "@/features/offers/api/queries/useFreshCount";
import type { OffersPage } from "@/features/offers/types";
import { makeOffer } from "@/test/fixtures";
import { renderQueryHook } from "@/test/render";
import { db } from "@/test/server";

describe("useFreshCount – licznik zakładki „Nowe” (TanStack Query)", () => {
  it("`select` zwraca samą liczbę, a w cache zostaje pełna odpowiedź (jedna oferta)", async () => {
    db.offers = [makeOffer({ status: "new" }), makeOffer({ status: "new" }), makeOffer({ status: "applied" })];
    const { result, client } = renderQueryHook(() => useFreshCount());
    await waitFor(() => expect(result.current.data).toBe(2));
    const cached = client.getQueryData<OffersPage>(offerKeys.freshCount())!;
    expect(cached.total).toBe(2);
    expect(cached.offers).toHaveLength(1); // limit=1 – liczy się tylko total
  });
});
