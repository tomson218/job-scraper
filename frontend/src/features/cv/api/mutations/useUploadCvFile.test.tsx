import { act, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useUploadCvFile } from "@/features/cv/api/mutations/useUploadCvFile";
import { metaKeys } from "@/features/meta/api/keys";
import { useConfig } from "@/features/settings/api/queries/useConfig";
import { makeMeta } from "@/test/fixtures";
import { createTestQueryClient, renderQueryHook } from "@/test/render";

describe("useUploadCvFile – wgranie pliku CV (TanStack Query)", () => {
  it("zwraca info o pliku i umiejętności z jego treści; plik widać przy profilu w configu", async () => {
    const client = createTestQueryClient();
    client.setQueryData(metaKeys.all, makeMeta());
    const { result } = renderQueryHook(() => ({ config: useConfig(), upload: useUploadCvFile() }), { client });
    await waitFor(() => expect(result.current.config.data?.cv_profiles[0].file).toBeNull());

    const file = new File(["python sql docker"], "Moje CV.pdf", { type: "application/pdf" });
    await act(() => result.current.upload.mutateAsync({ profileId: "cv1", file }));
    await waitFor(() => expect(result.current.upload.isSuccess).toBe(true)); // stan mutacji dociera do hooka asynchronicznie
    expect(result.current.upload.data).toMatchObject({
      file: { name: "Moje CV.pdf", size: 17 }, skills: ["Python", "SQL", "Docker"],
    });
    expect(client.getQueryState(metaKeys.all)?.isInvalidated).toBe(true); // „ma plik” przy ofertach

    await act(() => result.current.config.refetch());
    await waitFor(() => expect(result.current.config.data!.cv_profiles[0].file?.name).toBe("Moje CV.pdf"));
  });

  it("odrzucony typ pliku -> mutation.error z komunikatem backendu", async () => {
    const { result } = renderQueryHook(() => useUploadCvFile());
    act(() => result.current.mutate({ profileId: "cv1", file: new File(["MZ"], "virus.exe") }));
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error?.message).toMatch(/nieobsługiwany typ pliku/);
  });
});
