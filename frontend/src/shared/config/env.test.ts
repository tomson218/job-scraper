import { describe, expect, it, vi } from "vitest";

// Konfiguracja adresu API (frontend/.env) – bez testowania klienta HTTP; zapytania testują hooki TanStack Query.
describe("config/env – VITE_API_BASE_URL", () => {
  it("czyta adres API z frontend/.env", async () => {
    expect((await import("@/shared/config/env")).API_BASE_URL).toBe(import.meta.env.VITE_API_BASE_URL);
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
