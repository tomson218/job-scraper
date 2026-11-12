import { act, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useDeleteCvFile } from "@/features/cv/api/mutations/useDeleteCvFile";
import { useConfig } from "@/features/settings/api/queries/useConfig";
import { renderQueryHook } from "@/test/render";
import { db } from "@/test/server";

describe("useDeleteCvFile – usunięcie pliku CV (TanStack Query)", () => {
  it("usuwa plik; po odświeżeniu configu profil nie ma już pliku", async () => {
    db.cvFiles.cv1 = { name: "stare.pdf", size: 2048, uploaded: "2026-11-01T00:00:00Z" };
    const { result } = renderQueryHook(() => ({ config: useConfig(), remove: useDeleteCvFile() }));
    await waitFor(() => expect(result.current.config.data?.cv_profiles[0].file?.name).toBe("stare.pdf"));

    await act(() => result.current.remove.mutateAsync("cv1"));
    await waitFor(() => expect(result.current.remove.isSuccess).toBe(true)); // stan mutacji dociera do hooka asynchronicznie
    expect(result.current.remove.data).toEqual({ deleted: true });
    await act(() => result.current.config.refetch());
    await waitFor(() => expect(result.current.config.data!.cv_profiles[0].file).toBeNull());
  });

  it("brak pliku -> deleted=false", async () => {
    const { result } = renderQueryHook(() => useDeleteCvFile());
    await act(() => result.current.mutateAsync("cv1"));
    await waitFor(() => expect(result.current.isSuccess).toBe(true)); // stan mutacji dociera do hooka asynchronicznie
    expect(result.current.data).toEqual({ deleted: false });
  });
});
