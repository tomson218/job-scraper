import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ago, lines, splitList } from "@/shared/lib/format";

describe("ago", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-11T12:00:00Z"));
  });
  afterEach(() => vi.useRealTimers());

  it.each([
    ["2026-11-11T11:59:50Z", "1 min temu"],
    ["2026-11-11T11:30:00Z", "30 min temu"],
    ["2026-11-11T09:00:00Z", "3 godz. temu"],
    ["2026-11-10T12:00:00Z", "wczoraj"],
    ["2026-11-06T12:00:00Z", "5 dni temu"],
  ])("%s -> %s", (iso, expected) => {
    expect(ago(iso)).toBe(expected);
  });

  it("starsze niż miesiąc -> data", () => {
    expect(ago("2026-09-01T12:00:00Z")).toBe(new Date("2026-09-01T12:00:00Z").toLocaleDateString("pl-PL"));
  });

  it("puste / niepoprawne -> pusty tekst", () => {
    expect(ago("")).toBe("");
    expect(ago(null)).toBe("");
    expect(ago("nie-data")).toBe("");
  });
});

describe("lines", () => {
  it("dzieli po liniach, przycina, pomija puste", () => {
    expect(lines(" SQL \n\n Python|Py \n")).toEqual(["SQL", "Python|Py"]);
  });
  it("opcjonalnie także po przecinkach", () => {
    expect(lines("SQL, Python\nExcel", true)).toEqual(["SQL", "Python", "Excel"]);
    expect(lines("SQL, Python", false)).toEqual(["SQL, Python"]);
  });
});

describe("splitList", () => {
  it("lista z backendu 'a, b' -> tablica", () => {
    expect(splitList("SQL, Python")).toEqual(["SQL", "Python"]);
    expect(splitList("")).toEqual([]);
    expect(splitList(null)).toEqual([]);
  });
});
