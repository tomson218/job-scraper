import { act } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { metaKeys } from "@/features/meta/api/keys";
import { configKeys } from "@/features/settings/api/keys";
import { useSaveConfig } from "@/features/settings/api/mutations/useSaveConfig";
import type { Config } from "@/features/settings/types";
import { makeConfig, makeMeta } from "@/test/fixtures";
import { createTestQueryClient, renderQueryHook } from "@/test/render";
import { requests } from "@/test/server";

describe("useSaveConfig (PUT /api/config)", () => {
  it("wysyła tylko podane pola, zapisuje odpowiedź w cache i unieważnia meta", async () => {
    const client = createTestQueryClient();
    client.setQueryData(configKeys.all, makeConfig());
    client.setQueryData(metaKeys.all, makeMeta());
    const { result } = renderQueryHook(() => useSaveConfig(), { client });

    await act(() => result.current.mutateAsync({ keywords: ["Rust"] }));
    expect(requests.at(-1)).toMatchObject({ method: "PUT", body: { keywords: ["Rust"] } });
    expect(client.getQueryData<Config>(configKeys.all)!.keywords).toEqual(["Rust"]);
    expect(client.getQueryState(metaKeys.all)?.isInvalidated).toBe(true);
  });
});
