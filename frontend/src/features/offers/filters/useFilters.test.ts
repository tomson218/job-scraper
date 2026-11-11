import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DEFAULT_FILTERS } from "@/features/offers/filters/model";
import { useFilters } from "@/features/offers/filters/useFilters";

const STORAGE_KEY = "jobs.filters";

describe("useFilters", () => {
  it("startuje z domyślnych filtrów", () => {
    const { result } = renderHook(() => useFilters());
    expect(result.current.filters).toEqual(DEFAULT_FILTERS);
  });

  it("zapamiętuje w localStorage tylko trwałe ustawienia", () => {
    const { result } = renderHook(() => useFilters());
    act(() => result.current.update({ status: "applied", q: "python", voi: ["lodzkie"], remote: true }));
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)!);
    expect(saved).toMatchObject({ status: "applied", voi: ["lodzkie"] });
    expect(saved).not.toHaveProperty("q");
    expect(saved).not.toHaveProperty("remote");
  });

  it("odtwarza zapisane ustawienia, ignoruje nieznane klucze", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ status: "starred", maxLevel: 1, q: "stare", hacked: true }));
    const { result } = renderHook(() => useFilters());
    expect(result.current.filters).toMatchObject({ status: "starred", maxLevel: 1, q: "" });
    expect(result.current.filters).not.toHaveProperty("hacked");
  });

  it("uszkodzony localStorage -> domyślne filtry", () => {
    localStorage.setItem(STORAGE_KEY, "{nie-json");
    const { result } = renderHook(() => useFilters());
    expect(result.current.filters).toEqual(DEFAULT_FILTERS);
  });

  it("clear czyści filtry, ale zostawia zakładkę, CV i sortowanie", () => {
    const { result } = renderHook(() => useFilters());
    act(() => result.current.update({ status: "applied", cv: "cv1", sort: "salary", q: "x", sources: ["olx"], remote: true }));
    act(() => result.current.clear());
    expect(result.current.filters).toMatchObject({ status: "applied", cv: "cv1", sort: "salary", q: "", sources: [], remote: false });
  });
});
