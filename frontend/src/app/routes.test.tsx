// Testy całej aplikacji (trasy React Routera + atrapa backendu MSW), od adresu URL do zapytań API.
import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { offerKeys } from "@/features/offers/api/keys";
import { makeOffer } from "@/test/fixtures";
import { renderRoute, waitForOffers } from "@/test/render";
import { api, db, server } from "@/test/server";

const offerItem = (company: string) => screen.getByText(company).closest("li")!;
const shownCompanies = () => screen.getAllByRole("listitem").filter((li) => li.dataset.uid)
  .map((li) => within(li).getByRole("heading").nextElementSibling!.textContent!.split("·")[0].trim());
const tabs = () => screen.getByRole("navigation", { name: "Sekcje ofert" });
/** Parametry zapytań list ofert, które są w cache TanStack Query (klucz = parametry URL API). */
const cachedListParams = (client: ReturnType<typeof renderRoute>["client"]) =>
  client.getQueryCache().findAll({ queryKey: offerKeys.lists() }).map((q) => new URLSearchParams(String(q.queryKey[2])));

async function renderOffers(path = "/offers/active", firstCompany = "Alfa") {
  const r = renderRoute(path);
  await waitForOffers(firstCompany);
  return r;
}

describe("trasy i widoki", () => {
  it("/ przekierowuje na /offers/active", async () => {
    const { location } = renderRoute("/");
    await waitForOffers();
    expect(location()).toBe("/offers/active");
  });

  it("nieznana zakładka -> /offers/active; nieznany adres -> strona 404", async () => {
    const bad = renderRoute("/offers/hacked");
    await waitForOffers();
    expect(bad.location()).toBe("/offers/active");
    bad.unmount();

    renderRoute("/nie-ma-takiej");
    expect(await screen.findByRole("heading", { name: "Nie ma takiej strony" })).toBeInTheDocument();
  });

  it("menu: Moje CV i Ustawienia to osobne widoki; „Oferty” wraca do ostatniego widoku z filtrami", async () => {
    const { user, location } = await renderOffers("/offers/all?q=python&page=1", "Beta");
    const nav = screen.getByRole("navigation", { name: "Widoki" });

    await user.click(within(nav).getByRole("link", { name: /Moje CV/ }));
    expect(await screen.findByRole("heading", { name: "Moje CV" })).toBeInTheDocument();
    expect(location()).toBe("/cv");

    await user.click(within(nav).getByRole("link", { name: /Ustawienia/ }));
    expect(await screen.findByRole("heading", { name: "Ustawienia" })).toBeInTheDocument();

    await user.click(within(nav).getByRole("link", { name: /Oferty/ }));
    await waitFor(() => expect(location()).toBe("/offers/all?q=python&page=1"));
  });
});

describe("lista ofert – filtry w URL", () => {
  it("pokazuje oferty, statystyki i liczniki zakładek z API", async () => {
    await renderOffers();
    expect(screen.getByText(/4 ofert w bazie/)).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").filter((li) => li.dataset.uid)).toHaveLength(3);
    expect(screen.getByText("3 ofert")).toBeInTheDocument();
    expect(within(within(tabs()).getByRole("link", { name: /Ulubione/ })).getByText("1")).toBeInTheDocument();
    expect(within(offerItem("Gamma")).getByText(/14\s000 PLN\/mies\./)).toBeInTheDocument();
  });

  it("odświeżenie strony nie gubi filtrów: adres -> formularz i przefiltrowana strona wyników", async () => {
    db.offers = [
      ...Array.from({ length: 60 }, (_, i) => makeOffer({ uid: `m${i}`, title: `Python Dev ${i}`, company: `Pasuje ${i}`,
        status: "applied", source: "pracuj", remote: 1 })),
      makeOffer({ title: "Python Dev", company: "Inny portal", status: "applied", source: "justjoin", remote: 1 }),
      makeOffer({ title: "Python Dev", company: "Stacjonarna", status: "applied", source: "pracuj", remote: 0 }),
      makeOffer({ title: "Java Dev", company: "Inna fraza", status: "applied", source: "pracuj", remote: 1 }),
    ];
    renderRoute("/offers/applied?q=python&sources=pracuj&remote=1&size=50&page=2");
    expect(await screen.findByText("51–60 z 60")).toBeInTheDocument(); // strona 2 z 50 na stronie, tylko pasujące
    expect(shownCompanies()).toEqual(Array.from({ length: 10 }, (_, i) => `Pasuje ${50 + i}`));
    expect(screen.getByDisplayValue("python")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /pracuj\.pl/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("checkbox", { name: "Zdalnie" })).toBeChecked();
    expect(within(tabs()).getByRole("link", { name: /Aplikowałem/ })).toHaveAttribute("aria-current", "page");
  });

  it("zakładka to link: zmienia ścieżkę, zachowuje filtry i wraca na stronę 1", async () => {
    const { user, location } = await renderOffers("/offers/active?q=dev&page=2", "Beta");
    await user.click(within(tabs()).getByRole("link", { name: /Ulubione/ }));
    await waitFor(() => expect(location()).toBe("/offers/starred?q=dev"));
    await waitFor(() => expect(shownCompanies()).toEqual(["Beta"]));
  });

  it("wyszukiwarka: fraza w URL, wyniki zawężone, a w cache tylko JEDNO zapytanie dla frazy (debounce)", async () => {
    const { user, location, client } = await renderOffers();
    await user.type(screen.getByPlaceholderText(/Szukaj/), "python");
    await waitFor(() => expect(shownCompanies()).toEqual(["Beta"]));
    expect(location()).toBe("/offers/active?q=python");
    const phrases = cachedListParams(client).map((p) => p.get("q")).filter(Boolean);
    expect(phrases).toEqual(["python"]); // nie: "p", "py", "pyt"…
  });

  it("chip portalu: filtr w URL i w zapytaniu", async () => {
    const { user, location } = await renderOffers();
    await user.click(screen.getByRole("button", { name: /pracuj\.pl/ }));
    await waitFor(() => expect(shownCompanies()).toEqual(["Beta"]));
    expect(location()).toBe("/offers/active?sources=pracuj");
  });

  it("pusta baza -> zachęta do pobrania ofert", async () => {
    db.offers = [];
    renderRoute("/offers/active");
    expect(await screen.findByText("Pusto")).toBeInTheDocument();
  });

  it("błąd API -> komunikat zamiast listy", async () => {
    server.use(http.get(api("/offers"), () => HttpResponse.json({ error: "baza zablokowana" }, { status: 500 })));
    renderRoute("/offers/active");
    expect(await screen.findByText(/baza zablokowana/)).toBeInTheDocument();
  });
});

describe("lista ofert – paginacja", () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => makeOffer({ uid: `u${i}`, company: i === 0 ? "Alfa" : `Firma ${i}` }));

  it("strony 1, 2, 3… jako linki; strona w URL i w zapytaniu (offset)", async () => {
    db.offers = many(320);
    const { user, location } = await renderOffers();
    expect(screen.getByText("320 ofert · strona 1 z 3")).toBeInTheDocument();
    expect(screen.getByText("1–150 z 320")).toBeInTheDocument();
    const pages = screen.getByRole("navigation", { name: "Strony ofert" });
    expect(within(pages).getByRole("link", { name: "Strona 1" })).toHaveAttribute("aria-current", "page");

    await user.click(within(pages).getByRole("link", { name: "Strona 2" }));
    await waitFor(() => expect(location()).toBe("/offers/active?page=2"));
    expect(await screen.findByText("Firma 150")).toBeInTheDocument();
    expect(screen.getByText("151–300 z 320")).toBeInTheDocument();

    await user.click(within(pages).getByRole("link", { name: "Następna strona" }));
    await waitFor(() => expect(location()).toBe("/offers/active?page=3"));
    expect(await screen.findByText("301–320 z 320")).toBeInTheDocument();
    expect(within(pages).getByRole("link", { name: "Następna strona" })).toHaveAttribute("aria-disabled", "true");
  });

  it("zmiana liczby ofert na stronie -> rozmiar w URL, powrót na stronę 1", async () => {
    db.offers = many(320);
    const { user, location } = await renderOffers("/offers/active?page=2", "Firma 150");
    await user.click(screen.getByRole("combobox", { name: "Ofert na stronie" }));
    await user.click(await screen.findByRole("option", { name: "50" }));
    await waitFor(() => expect(location()).toBe("/offers/active?size=50"));
    expect(await screen.findByText("320 ofert · strona 1 z 7")).toBeInTheDocument();
    expect(screen.getByText("1–50 z 320")).toBeInTheDocument();
  });

  it("strona spoza zakresu (np. stary link) -> ostatnia istniejąca", async () => {
    const { location } = await renderOffers("/offers/active?page=9");
    await waitFor(() => expect(location()).toBe("/offers/active"));
  });

  it("zaznaczenie zostaje po przejściu na inną stronę", async () => {
    db.offers = many(160);
    const { user } = await renderOffers();
    await user.click(screen.getAllByRole("checkbox", { name: "Zaznacz ofertę" })[0]);
    await user.click(screen.getByRole("link", { name: "Strona 2" }));
    await screen.findByText("Firma 150");
    expect(screen.getByRole("toolbar", { name: "Akcje na zaznaczonych" })).toHaveTextContent("Zaznaczono: 1");
  });
});

describe("akcje na ofertach", () => {
  it("gwiazdka: PATCH starred=1 i od razu widoczna zmiana", async () => {
    const { user } = await renderOffers();
    const star = within(offerItem("Alfa")).getByRole("button", { name: "Ulubiona" });
    expect(star).toHaveAttribute("aria-pressed", "false");
    await user.click(star);
    expect(star).toHaveAttribute("aria-pressed", "true"); // od razu (optymistycznie)
    await user.click(within(tabs()).getByRole("link", { name: /Ulubione/ }));
    await waitFor(() => expect(shownCompanies()).toEqual(["Alfa", "Beta"])); // zapisane na serwerze
  });

  it("odrzucenie usuwa ofertę z zakładki „Do przejrzenia”", async () => {
    const { user } = await renderOffers();
    await user.click(within(offerItem("Alfa")).getByRole("button", { name: "Odrzuć (nie dla mnie)" }));
    await waitFor(() => expect(screen.queryByText("Alfa")).not.toBeInTheDocument());
    expect(await screen.findByText("Odrzucono")).toBeInTheDocument();
    await user.click(within(tabs()).getByRole("link", { name: /Odrzucone/ }));
    await waitFor(() => expect(shownCompanies()).toEqual(["Alfa"]));
  });

  it("nieudany zapis cofa zmianę i pokazuje błąd", async () => {
    server.use(http.patch(api("/offers/:uid"), () => HttpResponse.json({ error: "dysk pełny" }, { status: 500 })));
    const { user } = await renderOffers();
    await user.click(within(offerItem("Alfa")).getByRole("button", { name: "Odrzuć (nie dla mnie)" }));
    expect(await screen.findByText(/Nie zapisano: dysk pełny/)).toBeInTheDocument();
    expect(screen.getByText("Alfa")).toBeInTheDocument();
  });

  it("notatka: zapis przez dialog", async () => {
    const { user } = await renderOffers();
    await user.click(within(offerItem("Beta")).getByRole("button", { name: "Notatka" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByRole("textbox"), "rozmowa w piątek");
    await user.click(within(dialog).getByRole("button", { name: "Zapisz" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(await within(offerItem("Beta")).findByText("rozmowa w piątek")).toBeInTheDocument();
  });

  it("Shift+klik zaznacza zakres; „Przenieś do…” przenosi zaznaczone do wybranej sekcji", async () => {
    const { user } = await renderOffers();
    const boxes = screen.getAllByRole("checkbox", { name: "Zaznacz ofertę" });
    await user.click(boxes[0]);
    await user.keyboard("{Shift>}");
    await user.click(boxes[2]);
    await user.keyboard("{/Shift}");
    const bar = screen.getByRole("toolbar", { name: "Akcje na zaznaczonych" });
    expect(within(bar).getByText(/Zaznaczono: 3/)).toBeInTheDocument();

    const move = within(bar).getByRole("button", { name: "Przenieś" });
    expect(move).toBeDisabled(); // najpierw wybór sekcji
    await user.click(within(bar).getByRole("combobox", { name: "Przenieś do sekcji" }));
    await user.click(await screen.findByRole("option", { name: "Aplikowałem" }));
    await user.click(move);
    expect(await screen.findByText("Zmieniono 3 ofert")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole("toolbar")).not.toBeInTheDocument());
    await user.click(within(tabs()).getByRole("link", { name: /Aplikowałem/ }));
    await waitFor(() => expect(shownCompanies()).toEqual(["Alfa", "Beta", "Gamma"]));
  });

  it("Esc odznacza wszystko", async () => {
    const { user } = await renderOffers();
    await user.click(screen.getAllByRole("checkbox", { name: "Zaznacz ofertę" })[0]);
    expect(screen.getByRole("toolbar")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
  });

  it("„Zaznacz wszystkie pasujące” obejmuje oferty ze wszystkich stron; przeniesienie wielu do ukrytych wymaga potwierdzenia", async () => {
    db.offers = Array.from({ length: 160 }, (_, i) => makeOffer({ uid: `u${i}`, company: i === 0 ? "Alfa" : `Firma ${i}` }));
    const { user } = await renderOffers();
    expect(screen.getByText("160 ofert · strona 1 z 2")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /Zaznacz wszystkie pasujące do filtrów \(160\)/ }));
    const bar = await screen.findByRole("toolbar", { name: "Akcje na zaznaczonych" });
    expect(within(bar).getByText("Zaznaczono: 160 (wszystkie pasujące)")).toBeInTheDocument();

    await user.click(within(bar).getByRole("combobox", { name: "Przenieś do sekcji" }));
    await user.click(await screen.findByRole("option", { name: "Ukryte" }));
    await user.click(within(bar).getByRole("button", { name: "Przenieś" }));
    const dlg = await screen.findByRole("alertdialog");
    expect(dlg).toHaveTextContent("Przenieść 160 ofert do „Ukryta”?");
    expect(dlg).toHaveTextContent("także z innych stron");
    await user.click(within(dlg).getByRole("button", { name: "Anuluj" }));
    expect(screen.getByText("160 ofert · strona 1 z 2")).toBeInTheDocument(); // nic nie zmieniono

    await user.click(within(bar).getByRole("combobox", { name: "Przenieś do sekcji" }));
    await user.click(await screen.findByRole("option", { name: "Ukryte" }));
    await user.click(within(bar).getByRole("button", { name: "Przenieś" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Tak" }));
    expect(await screen.findByText("Zmieniono 160 ofert")).toBeInTheDocument(); // także 10 ofert ze strony 2
    expect(await screen.findByText(/Nic nie pasuje do filtrów/)).toBeInTheDocument();
  });

  it("zmiana filtrów (inna zakładka) czyści zaznaczenie", async () => {
    const { user } = await renderOffers();
    await user.click(screen.getByRole("button", { name: /Zaznacz wszystkie pasujące/ }));
    expect(await screen.findByRole("toolbar")).toBeInTheDocument();
    await user.click(within(tabs()).getByRole("link", { name: /Ulubione/ }));
    await waitFor(() => expect(screen.queryByRole("toolbar")).not.toBeInTheDocument());
  });
});

describe("aplikowanie z najlepiej pasującym CV", () => {
  it("„Aplikuj” pokazuje CV od najlepszego, link do pliku; wybór otwiera ofertę i zapisuje wysłane CV", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    const { user } = await renderOffers();
    const gamma = offerItem("Gamma");
    expect(within(offerItem("Alfa")).queryByRole("button", { name: /Aplikuj –/ })).not.toBeInTheDocument();

    await user.click(within(gamma).getByRole("button", { name: "Aplikuj – najlepsze CV: Data" }));
    const list = await screen.findByRole("list", { name: "Profile CV od najlepszego" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent(/Data.*82%.*najlepsze/);
    expect(rows[1]).toHaveTextContent(/Web.*31%.*bez pliku/);
    expect(within(rows[0]).getByRole("link", { name: "Pobierz plik CV Data" })).toHaveAttribute("href", "/api/cv/cv1/file");

    await user.click(within(rows[0]).getByRole("button", { name: "Aplikuj z CV Data" }));
    expect(open).toHaveBeenCalledWith(db.offers[2].url, "_blank", "noopener,noreferrer");
    expect(await screen.findByText("Aplikowano z CV „Data”")).toBeInTheDocument();
    expect(await within(offerItem("Gamma")).findByText(/wysłane CV: Data/)).toBeInTheDocument();
  });
});

describe("pobieranie ofert", () => {
  it("start pobierania, postęp, a po zakończeniu z nowymi ofertami – widok „Nowe” (z tymi samymi filtrami)", async () => {
    const { user, location } = await renderOffers("/offers/active?q=sql&page=1");
    await user.click(screen.getByRole("button", { name: /Pobierz nowe oferty/ }));
    expect(await screen.findByText(/Pobieram|Uruchamiam/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Pobierz nowe oferty/ })).toBeDisabled();
    expect(await screen.findByText(/Gotowe – 2 nowych ofert/, {}, { timeout: 5000 })).toBeInTheDocument();
    await waitFor(() => expect(location()).toBe("/offers/fresh?q=sql"));
  });
});
