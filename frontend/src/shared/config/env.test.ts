import { describe, expect, it, vi } from "vitest";
import { http } from "@/shared/lib/http";

describe("config/env – adres API z frontend/.env", () => {
  it("instancja axiosa używa VITE_API_BASE_URL", () => {
    expect(http.defaults.baseURL).toBe(import.meta.env.VITE_API_BASE_URL);
    expect(http.getUri({ url: "/meta" })).toBe(`${import.meta.env.VITE_API_BASE_URL}/meta`);
  });

  it("bez VITE_API_BASE_URL -> czytelny błąd przy starcie", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "");
    vi.resetModules();
    await expect(import("@/shared/config/env")).rejects.toThrow(/VITE_API_BASE_URL/);
  });

  it("obcina końcowy ukośnik", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "http://host/api//");
    vi.resetModules();
    expect((await import("@/shared/config/env")).API_BASE_URL).toBe("http://host/api");
  });
});
