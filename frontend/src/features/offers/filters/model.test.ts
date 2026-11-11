import { describe, expect, it } from "vitest";
import { makeOffer } from "@/test/fixtures";
import { DEFAULT_FILTERS, fitsTab, normalize, toParams } from "@/features/offers/filters/model";
import type { Filters } from "@/features/offers/types";

const f = (over: Partial<Filters> = {}): Filters => ({ ...DEFAULT_FILTERS, ...over });

describe("toParams", () => {
  it("domyślne filtry -> tylko status, ukrywanie nieaktualnych i sortowanie", () => {
    expect(Object.fromEntries(toParams(f()))).toEqual({ status: "active", hide_dead: "1", sort: "newest" });
  });

  it("mapuje wszystkie filtry na parametry backendu", () => {
    const p = toParams(f({
      status: "applied", q: "python", sources: ["justjoin", "pracuj"], keyword: "SQL", contracts: ["uop"],
      nob2b: true, voi: ["lodzkie", "slaskie"], voiRemote: true, maxLevel: 2, levelUnknown: false,
      hideDead: false, cv: "best", minFit: 55, remote: true, salary: true, days: 7, sort: "fit",
    }));
    expect(Object.fromEntries(p)).toEqual({
      status: "applied", q: "python", sources: "justjoin,pracuj", keyword: "SQL", contracts: "uop", nob2b: "1",
      voi: "lodzkie,slaskie", voi_remote: "1", max_level: "2", level_unknown: "0", cv: "best", min_fit: "55",
      remote: "1", salary: "1", days: "7", sort: "fit",
    });
  });

  it("voi_remote tylko przy wybranym województwie, min_fit tylko z CV", () => {
    const p = toParams(f({ voiRemote: true, minFit: 70 }));
    expect(p.has("voi_remote")).toBe(false);
    expect(p.has("min_fit")).toBe(false);
  });

  it("sortowanie po dopasowaniu bez CV zamienia na najnowsze", () => {
    expect(toParams(f({ sort: "fit", cv: "" })).get("sort")).toBe("newest");
  });

  it("dokleja parametry dodatkowe (stronicowanie)", () => {
    const p = toParams(f(), { limit: 150, offset: 300 });
    expect(p.get("limit")).toBe("150");
    expect(p.get("offset")).toBe("300");
  });
});

describe("fitsTab", () => {
  it.each([
    ["all", { status: "rejected" as const }, true],
    ["active", { status: "interesting" as const }, true],
    ["active", { status: "hidden" as const }, false],
    ["fresh", { status: "new" as const }, true],
    ["fresh", { status: "applied" as const }, false],
    ["starred", { starred: 1 }, true],
    ["starred", { starred: 0 }, false],
    ["applied", { status: "applied" as const }, true],
    ["applied", { status: "new" as const }, false],
  ] as const)("zakładka %s, oferta %o -> %s", (status, over, expected) => {
    expect(fitsTab(makeOffer(over), f({ status, hideDead: false }))).toBe(expected);
  });

  it("nieaktualne oferty znikają przy hideDead", () => {
    const dead = makeOffer({ alive: "dead" });
    expect(fitsTab(dead, f({ status: "all", hideDead: true }))).toBe(false);
    expect(fitsTab(dead, f({ status: "all", hideDead: false }))).toBe(true);
  });
});

describe("normalize (spójność CV i sortowania)", () => {
  it("wybór CV przełącza sortowanie z najnowszych na dopasowanie", () => {
    const prev = f();
    expect(normalize({ ...prev, cv: "best" }, prev).sort).toBe("fit");
  });

  it("wyłączenie CV wraca z sortowania po dopasowaniu", () => {
    const prev = f({ cv: "best", sort: "fit" });
    expect(normalize({ ...prev, cv: "" }, prev).sort).toBe("newest");
  });

  it("sortowanie po dopasowaniu bez CV włącza najlepszy profil", () => {
    const prev = f();
    expect(normalize({ ...prev, sort: "fit" }, prev).cv).toBe("best");
  });

  it("nie rusza innego sortowania przy wyborze CV", () => {
    const prev = f({ sort: "salary" });
    expect(normalize({ ...prev, cv: "cv1" }, prev).sort).toBe("salary");
  });
});
