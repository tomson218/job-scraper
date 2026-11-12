import { act, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useUploadCvFile } from "@/features/cv/api/mutations/useUploadCvFile";
import type { CvUploadResult } from "@/features/cv/types";
import { metaKeys } from "@/features/meta/api/keys";
import { makeMeta } from "@/test/fixtures";
import { createTestQueryClient, renderQueryHook } from "@/test/render";
import { requests } from "@/test/server";

describe("useUploadCvFile (POST /api/cv/<id>/file)", () => {
  it("wysyła plik jako multipart (pole „file”) i zwraca rozpoznane umiejętności", async () => {
    const client = createTestQueryClient();
    client.setQueryData(metaKeys.all, makeMeta());
    const { result } = renderQueryHook(() => useUploadCvFile(), { client });
    const file = new File(["python sql"], "Moje CV.pdf", { type: "application/pdf" });

    let res!: CvUploadResult;
    await act(async () => { res = await result.current.mutateAsync({ profileId: "cv 1", file }); });
    expect(res.file).toMatchObject({ name: "Moje CV.pdf", size: 10 });
    expect(res.skills).toEqual(["Python", "SQL", "Docker"]);
    const req = requests.at(-1)!;
    expect(req.url.pathname).toBe("/api/cv/cv%201/file"); // id zakodowane w URL
    expect(req.body).toEqual({ file: { name: "Moje CV.pdf", size: 10 } });
    expect(client.getQueryState(metaKeys.all)?.isInvalidated).toBe(true); // „ma plik” przy ofertach
  });

  it("odrzucony typ pliku -> błąd z komunikatem backendu", async () => {
    const { result } = renderQueryHook(() => useUploadCvFile());
    act(() => result.current.mutate({ profileId: "cv1", file: new File(["MZ"], "virus.exe") }));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toMatch(/nieobsługiwany typ pliku/);
  });
});
