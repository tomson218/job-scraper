import { act } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useDeleteCvFile } from "@/features/cv/api/mutations/useDeleteCvFile";
import { renderQueryHook } from "@/test/render";
import { requests } from "@/test/server";

describe("useDeleteCvFile (DELETE /api/cv/<id>/file)", () => {
  it("usuwa plik CV profilu", async () => {
    const { result } = renderQueryHook(() => useDeleteCvFile());
    let res!: { deleted: boolean };
    await act(async () => { res = await result.current.mutateAsync("cv1"); });
    expect(res).toEqual({ deleted: true });
    expect(requests.at(-1)).toMatchObject({ method: "DELETE" });
    expect(requests.at(-1)!.url.pathname).toBe("/api/cv/cv1/file");
  });
});
