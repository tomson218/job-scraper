import { waitFor } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { metaKeys } from "@/features/meta/api/keys";
import { useMeta } from "@/features/meta/api/queries/useMeta";
import { ApiError } from "@/shared/lib/http";
import { renderQueryHook } from "@/test/render";
import { api, server } from "@/test/server";

describe("useMeta – metadane panelu (TanStack Query)", () => {
  it("dane są w cache pod metaKeys.all", async () => {
    const { result, client } = renderQueryHook(() => useMeta());
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data!.stats.total).toBe(4);
    expect(result.current.data!.sources.map((s) => s.key)).toEqual(["justjoin", "pracuj"]);
    expect(client.getQueryData(metaKeys.all)).toBe(result.current.data);
  });

  it("serwer nieosiągalny -> query.error: ApiError z czytelnym komunikatem", async () => {
    server.use(http.get(api("/meta"), () => HttpResponse.error()));
    const { result } = renderQueryHook(() => useMeta());
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(ApiError);
    expect(result.current.error!.message).toMatch(/Brak połączenia z serwerem/);
  });

  it("błąd bez treści JSON -> query.error ze statusem i opisem HTTP", async () => {
    server.use(http.get(api("/meta"), () => new HttpResponse("boom", { status: 502, statusText: "Bad Gateway" })));
    const { result } = renderQueryHook(() => useMeta());
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ message: "502 Bad Gateway", status: 502 });
  });

  it("anulowanie zapytania (cancelQueries) nie zostawia błędu w cache", async () => {
    server.use(http.get(api("/meta"), async () => { await delay(200); return HttpResponse.json({}); }));
    const { result, client } = renderQueryHook(() => useMeta());
    await waitFor(() => expect(result.current.isFetching).toBe(true));
    await client.cancelQueries({ queryKey: metaKeys.all });
    expect(client.getQueryState(metaKeys.all)?.status).toBe("pending");
    expect(client.getQueryState(metaKeys.all)?.error).toBeNull();
  });
});
