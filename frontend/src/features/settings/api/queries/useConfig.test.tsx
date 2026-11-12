import { waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useConfig } from "@/features/settings/api/queries/useConfig";
import { renderQueryHook } from "@/test/render";
import { requests } from "@/test/server";

describe("useConfig (GET /api/config)", () => {
  it("pobiera ustawienia razem z profilami CV", async () => {
    const { result } = renderQueryHook(() => useConfig());
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data!.keywords).toEqual(["SQL", "C#|.NET"]);
    expect(result.current.data!.cv_profiles[0]).toMatchObject({ id: "cv1", name: "Data" });
  });

  it("staleTime 0: nowy widok (nowy obserwator) zawsze pobiera świeży config", async () => {
    const first = renderQueryHook(() => useConfig());
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    renderQueryHook(() => useConfig(), { client: first.client });
    await waitFor(() => expect(requests.filter((r) => r.url.pathname === "/api/config")).toHaveLength(2));
  });
});
