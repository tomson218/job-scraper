import { act } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useExtractCvSkills } from "@/features/cv/api/mutations/useExtractCvSkills";
import { renderQueryHook } from "@/test/render";
import { requests } from "@/test/server";

describe("useExtractCvSkills (POST /api/cv/extract)", () => {
  it("wysyła treść CV i zwraca rozpoznane umiejętności", async () => {
    const { result } = renderQueryHook(() => useExtractCvSkills());
    let res!: { skills: string[] };
    await act(async () => { res = await result.current.mutateAsync("Python, SQL i Power BI"); });
    expect(res.skills).toEqual(["Python", "SQL", "Power BI"]);
    expect(requests.at(-1)).toMatchObject({ method: "POST", body: { text: "Python, SQL i Power BI" } });
  });
});
