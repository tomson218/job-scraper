import { http as mswHttp, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { api, server } from "@/test/server";
import { ApiError, createHttpClient, http } from ".";

describe("instancja http (axios)", () => {
  it("używa adresu z VITE_API_BASE_URL", () => {
    expect(http.defaults.baseURL).toBe(import.meta.env.VITE_API_BASE_URL);
    expect(http.getUri({ url: "/meta" })).toBe(`${import.meta.env.VITE_API_BASE_URL}/meta`);
  });

  it("tablice w parametrach -> 'a,b', puste pomijane", async () => {
    let query = "";
    server.use(mswHttp.get(api("/echo"), ({ request }) => {
      query = new URL(request.url).search;
      return HttpResponse.json({});
    }));
    await http.get("/echo", { params: { sources: ["justjoin", "pracuj"], q: "", x: undefined, n: 3 } });
    expect(decodeURIComponent(query)).toBe("?sources=justjoin,pracuj&n=3");
  });

  it("błąd backendu -> ApiError z polem `error` i statusem", async () => {
    server.use(mswHttp.post(api("/offers/bulk"), () => HttpResponse.json({ error: "zły status" }, { status: 400 })));
    const err = await http.post("/offers/bulk", {}).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ message: "zły status", status: 400 });
  });

  it("błąd bez treści JSON -> status i opis HTTP", async () => {
    server.use(mswHttp.get(api("/meta"), () => new HttpResponse("boom", { status: 500, statusText: "Internal Server Error" })));
    await expect(http.get("/meta")).rejects.toMatchObject({ message: "500 Internal Server Error", status: 500 });
  });

  it("brak połączenia -> komunikat po polsku", async () => {
    server.use(mswHttp.get(api("/meta"), () => HttpResponse.error()));
    await expect(http.get("/meta")).rejects.toMatchObject({ message: expect.stringContaining("Brak połączenia") });
  });

  it("anulowanie nie jest zamieniane na ApiError (TanStack Query anuluje przy zmianie filtrów)", async () => {
    const ctrl = new AbortController();
    ctrl.abort();
    const err = await http.get("/meta", { signal: ctrl.signal }).catch((e: unknown) => e);
    expect(err).not.toBeInstanceOf(ApiError);
  });

  it("createHttpClient pozwala utworzyć klienta z innym adresem", () => {
    const c = createHttpClient({ baseURL: "http://example.test/api", timeout: 5 });
    expect(c.defaults).toMatchObject({ baseURL: "http://example.test/api", timeout: 5 });
  });
});

describe("config/env", () => {
  it("bez VITE_API_BASE_URL -> czytelny błąd", async () => {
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
