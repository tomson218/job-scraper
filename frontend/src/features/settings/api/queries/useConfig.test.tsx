import { waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { configKeys } from "@/features/settings/api/keys";
import { useConfig } from "@/features/settings/api/queries/useConfig";
import { renderQueryHook } from "@/test/render";

describe("useConfig – ustawienia (TanStack Query)", () => {
  it("pobiera ustawienia razem z profilami CV", async () => {
    const { result } = renderQueryHook(() => useConfig());
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data!.keywords).toEqual(["SQL", "C#|.NET"]);
    expect(result.current.data!.cv_profiles[0]).toMatchObject({ id: "cv1", name: "Data", file: null });
  });

  it("staleTime 0: nowy widok (nowy obserwator) pobiera config na nowo", async () => {
    const first = renderQueryHook(() => useConfig());
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    renderQueryHook(() => useConfig(), { client: first.client });
    await waitFor(() => expect(first.client.getQueryState(configKeys.all)!.dataUpdateCount).toBe(2));
  });
});
