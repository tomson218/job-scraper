import { describe, expect, it } from "vitest";
import { makeOffer } from "@/test/fixtures";
import { isContractTag, salaryLabel } from "@/features/offers/lib/format";

// toLocaleString("pl-PL") używa twardej spacji jako separatora tysięcy
const nb = (s: string) => s.replace(/ | /g, " ");

describe("salaryLabel", () => {
  it("widełki miesięczne", () => {
    const l = salaryLabel(makeOffer({ salary_month_min: 10000, salary_month_max: 14000, salary_currency: "PLN", salary_period: "month" }));
    expect(nb(l.main)).toBe("10 000–14 000 PLN/mies.");
    expect(l.orig).toBe("");
  });

  it("jedna kwota, gdy min = max (pl-PL nie grupuje liczb 4-cyfrowych)", () => {
    expect(nb(salaryLabel(makeOffer({ salary_month_min: 8000, salary_month_max: 8000 })).main)).toBe("8000 PLN/mies.");
    expect(nb(salaryLabel(makeOffer({ salary_month_min: 12000, salary_month_max: 12000 })).main)).toBe("12 000 PLN/mies.");
  });

  it("przeliczone z godzinowych: znak ≈ i oryginał w podpowiedzi", () => {
    const l = salaryLabel(makeOffer({
      salary_month_min: 16800, salary_month_max: 25200, salary_currency: "PLN", salary_period: "hour", salary_text: "100–150 PLN/h",
    }));
    expect(nb(l.main)).toBe(" ≈16 800–25 200 PLN/mies.");
    expect(l.orig).toBe("100–150 PLN/h");
  });

  it("bez liczb -> tekst z portalu albo pusto", () => {
    expect(salaryLabel(makeOffer({ salary_text: "do negocjacji" })).main).toBe("do negocjacji");
    expect(salaryLabel(makeOffer()).main).toBe("");
  });
});

describe("isContractTag", () => {
  it.each(["UoP", "b2b", "umowa o pracę", "Kontrakt B2B", " zlecenie ", "staż", "MANDATE_CONTRACT"])("%s to typ umowy", (t) => {
    expect(isContractTag(t)).toBe(true);
  });
  it.each(["Python", "SQL", "umowa", "B2B Sales"])("%s to nie typ umowy", (t) => {
    expect(isContractTag(t)).toBe(false);
  });
});
