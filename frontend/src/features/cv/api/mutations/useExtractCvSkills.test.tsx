import { act, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useExtractCvSkills } from "@/features/cv/api/mutations/useExtractCvSkills";
import { renderQueryHook } from "@/test/render";

describe("useExtractCvSkills – umiejętności z treści CV (TanStack Query)", () => {
  it("zwraca umiejętności rozpoznane w przekazanym tekście", async () => {
    const { result } = renderQueryHook(() => useExtractCvSkills());
    await act(() => result.current.mutateAsync("Pracowałem z Python, SQL i Power BI."));
    await waitFor(() => expect(result.current.isSuccess).toBe(true)); // stan mutacji dociera do hooka asynchronicznie
    expect(result.current.data).toEqual({ skills: ["Python", "SQL", "Power BI"] });
    expect(result.current.variables).toBe("Pracowałem z Python, SQL i Power BI.");

    await act(() => result.current.mutateAsync("React i TypeScript"));
    await waitFor(() => expect(result.current.isSuccess).toBe(true)); // stan mutacji dociera do hooka asynchronicznie
    expect(result.current.data).toEqual({ skills: ["React", "TypeScript"] });
  });
});
