import { describe, expect, it } from "vitest";
import { DEFAULT_FILTERS } from "@/features/offers/filters/model";
import { DEFAULT_PAGING, filtersFromSearch, offersPath, pagingFromSearch, searchFromFilters } from "@/features/offers/filters/url";
import type { Filters } from "@/features/offers/types";

const sp = (s: string) => new URLSearchParams(s);

describe("filtry w URL", () => {
  it("domyślne filtry i strona 1 -> pusty query string (krótki adres)", () => {
    expect(searchFromFilters(DEFAULT_FILTERS).toString()).toBe("");
    expect(offersPath(DEFAULT_FILTERS)).toBe("/offers/active");
  });

  it("URL -> filtry -> URL daje to samo (odświeżenie strony nic nie gubi)", () => {
    const f: Filters = {
      ...DEFAULT_FILTERS, status: "applied", q: "python", sources: ["justjoin", "pracuj"], keyword: "SQL",
      contracts: ["uop"], nob2b: true, voi: ["lodzkie"], voiRemote: false, maxLevel: 2, levelUnknown: false,
      hideDead: false, cv: "best", minFit: 55, remote: true, salary: true, days: 7, sort: "fit",
    };
    const paging = { page: 3, size: 50 };
    const url = searchFromFilters(f, paging);
    expect(filtersFromSearch("applied", url)).toEqual(f);
    expect(pagingFromSearch(url)).toEqual(paging);
    expect(offersPath(f, paging)).toBe(`/offers/applied?${url}`);
  });

  it("czytelne parametry: listy po przecinku, wartości domyślne pominięte", () => {
    const url = searchFromFilters({ ...DEFAULT_FILTERS, sources: ["olx", "linkedin"], hideDead: false }, { page: 2, size: 150 });
    expect(url.toString()).toBe("sources=olx%2Clinkedin&hide_dead=0&page=2");
  });

  it("błędne wartości z ręcznie wpisanego adresu -> domyślne", () => {
    const f = filtersFromSearch("active", sp("max_level=9&sort=hack&days=-3&min_fit=abc"));
    expect(f).toMatchObject({ maxLevel: 3, sort: "newest", days: 0, minFit: 0 });
    expect(pagingFromSearch(sp("page=0&size=7"))).toEqual(DEFAULT_PAGING);
    expect(pagingFromSearch(sp("page=-2&size=300"))).toEqual({ page: 1, size: 300 });
  });
});
