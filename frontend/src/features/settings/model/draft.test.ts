import { describe, expect, it } from "vitest";
import { makeConfig } from "@/test/fixtures";
import { toConfigUpdate, toDraft } from "@/features/settings/model/draft";

describe("draft ustawień", () => {
  it("config -> draft -> update zachowuje dane", () => {
    const cfg = makeConfig();
    const upd = toConfigUpdate(toDraft(cfg));
    expect(upd).not.toHaveProperty("cv_profiles"); // profile CV zapisuje widok /cv – ustawienia ich nie nadpisują
    expect(upd).toMatchObject({
      keywords: cfg.keywords, exclude_keywords: cfg.exclude_keywords, max_pages: 2, location: "Polska",
      headless: true, my_voivodeships: ["swietokrzyskie"],
      alive_check: { after_scrape: true, hours: 24 },
    });
  });

  it("„pokazuj okno przeglądarki” to odwrotność headless", () => {
    expect(toDraft(makeConfig({ headless: false })).visible).toBe(true);
    expect(toConfigUpdate({ ...toDraft(makeConfig()), visible: true }).headless).toBe(false);
  });

  it("czyści tekst z formularza: puste linie, spacje, zera", () => {
    const d = { ...toDraft(makeConfig()), keywords: " SQL \n\n Excel ", pages: 0, aliveHours: 0, location: "  Kraków " };
    expect(toConfigUpdate(d)).toMatchObject({ keywords: ["SQL", "Excel"], max_pages: 2, location: "Kraków", alive_check: { hours: 24 } });
  });

  it("portale: wysyła enabled, a list_urls/link_pattern tylko tym, które je mają", () => {
    const d = toDraft(makeConfig());
    d.sources.solidjobs.list_urls = [" https://a/{kw} ", "", "https://b"];
    const { sources } = toConfigUpdate(d);
    expect(sources).toEqual({
      justjoin: { enabled: true },
      solidjobs: { enabled: false, list_urls: ["https://a/{kw}", "https://b"], link_pattern: "/offer/" },
    });
  });

  it("draft to kopia – edycja nie zmienia oryginalnego configu", () => {
    const cfg = makeConfig();
    const d = toDraft(cfg);
    d.sources.justjoin.enabled = false;
    d.myVoi.push("lodzkie");
    expect(cfg.sources.justjoin.enabled).toBe(true);
    expect(cfg.my_voivodeships).toEqual(["swietokrzyskie"]);
  });
});
