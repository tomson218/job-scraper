import { act, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { metaKeys } from "@/features/meta/api/keys";
import { configKeys } from "@/features/settings/api/keys";
import { useSaveConfig } from "@/features/settings/api/mutations/useSaveConfig";
import type { Config } from "@/features/settings/types";
import { makeConfig, makeMeta } from "@/test/fixtures";
import { createTestQueryClient, renderQueryHook } from "@/test/render";

describe("useSaveConfig – zapis ustawień (TanStack Query)", () => {
  it("odpowiedź serwera trafia do cache configu, a meta jest unieważniona", async () => {
    const client = createTestQueryClient();
    client.setQueryData(configKeys.all, makeConfig());
    client.setQueryData(metaKeys.all, makeMeta());
    const { result } = renderQueryHook(() => useSaveConfig(), { client });

    await act(() => result.current.mutateAsync({ keywords: ["Rust"] }));
    await waitFor(() => expect(result.current.isSuccess).toBe(true)); // stan mutacji dociera do hooka asynchronicznie
    expect(result.current.variables).toEqual({ keywords: ["Rust"] });
    const cached = client.getQueryData<Config>(configKeys.all)!;
    expect(cached).toEqual(result.current.data);
    expect(cached.keywords).toEqual(["Rust"]);
    expect(cached.cv_profiles.map((p) => p.name)).toEqual(["Data"]); // pola, których nie wysłano, zostają
    expect(client.getQueryState(metaKeys.all)?.isInvalidated).toBe(true);
  });
});
