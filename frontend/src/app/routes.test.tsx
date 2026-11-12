// Testy całej aplikacji (trasy React Routera + atrapa backendu MSW), od adresu URL do zapytań API.
import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { idleJob, makeOffer } from "@/test/fixtures";
import { renderRoute, waitForOffers } from "@/test/render";
import { api, db, requests, server } from "@/test/server";

const offerItem = (company: string) => screen.getByText(company).closest("li")!;
const offerRequests = () => requests.filter((r) => r.method === "GET" && r.url.pathname.endsWith("/offers"));
const lastOfferParams = () => offerRequests().at(-1)!.url.searchParams;
const tabs = () => screen.getByRole("navigation", { name: "Sekcje ofert" });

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
    const { user, location } = await renderOffers("/offers/all?q=python&page=1"); // atrapa nie filtruje po q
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

  it("odświeżenie strony nie gubi filtrów: wszystko z adresu trafia do formularza i zapytania", async () => {
    db.offers = [...db.offers, ...Array.from({ length: 200 }, (_, i) => makeOffer({ uid: `x${i}`, status: "applied" }))];
    renderRoute("/offers/applied?q=python&sources=pracuj&remote=1&size=50&page=2");
    await waitFor(() => expect(lastOfferParams().get("status")).toBe("applied"));
    expect(Object.fromEntries(lastOfferParams())).toMatchObject({
      status: "applied", q: "python", sources: "pracuj", remote: "1", limit: "50", offset: "50",
    });
    expect(await screen.findByDisplayValue("python")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /pracuj\.pl/ })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("checkbox", { name: "Zdalnie" })).toBeChecked();
    expect(within(tabs()).getByRole("link", { name: /Aplikowałem/ })).toHaveAttribute("aria-current", "page");
  });

  it("zakładka to link: zmienia ścieżkę, zachowuje filtry i wraca na stronę 1", async () => {
    const { user, location } = await renderOffers("/offers/active?q=dev&page=2");
    await user.click(within(tabs()).getByRole("link", { name: /Ulubione/ }));
    await waitFor(() => expect(location()).toBe("/offers/starred?q=dev"));
    await waitFor(() => expect(lastOfferParams().get("status")).toBe("starred"));
  });

  it("wyszukiwarka: fraza w URL (bez nowych wpisów w historii) i jedno zapytanie po opóźnieniu", async () => {
    const { user, location, router } = await renderOffers();
    const before = offerRequests().length;
    const historyBefore = router.state.historyAction;
    await user.type(screen.getByPlaceholderText(/Szukaj/), "python");
    await waitFor(() => expect(lastOfferParams().get("q")).toBe("python"));
    expect(location()).toBe("/offers/active?q=python");
    expect(offerRequests().length - before).toBe(1);
    expect(router.state.historyAction).toBe(historyBefore === "POP" ? "REPLACE" : historyBefore);
  });

  it("chip portalu: filtr w URL i w zapytaniu", async () => {
    const { user, location } = await renderOffers();
    await user.click(screen.getByRole("button", { name: /pracuj\.pl/ }));
    await waitFor(() => expect(lastOfferParams().get("sources")).toBe("pracuj"));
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
    await waitFor(() => expect(lastOfferParams().get("offset")).toBe("150"));
    expect(location()).toBe("/offers/active?page=2");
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
    await waitFor(() => expect(lastOfferParams().get("limit")).toBe("50"));
    expect(await screen.findByText("320 ofert · strona 1 z 7")).toBeInTheDocument();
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
    expect(star).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(requests).toContainEqual(expect.objectContaining({ method: "PATCH", body: { starred: 1 } })));
  });

  it("odrzucenie usuwa ofertę z zakładki „Do przejrzenia”", async () => {
    const { user } = await renderOffers();
    await user.click(within(offerItem("Alfa")).getByRole("button", { name: "Odrzuć (nie dla mnie)" }));
    await waitFor(() => expect(screen.queryByText("Alfa")).not.toBeInTheDocument());
    expect(await screen.findByText("Odrzucono")).toBeInTheDocument();
    expect(db.offers.find((o) => o.uid === "a")!.status).toBe("rejected");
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
    expect(requests).toContainEqual(expect.objectContaining({ method: "PATCH", body: { note: "rozmowa w piątek" } }));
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
    await waitFor(() => expect(requests).toContainEqual(expect.objectContaining({
      method: "POST", body: { status: "applied", uids: ["a", "b", "c"] },
    })));
    await waitFor(() => expect(screen.queryByRole("toolbar")).not.toBeInTheDocument());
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
    expect(requests.some((r) => r.url.pathname.endsWith("/offers/uids") && r.url.searchParams.get("status") === "active")).toBe(true);

    await user.click(within(bar).getByRole("combobox", { name: "Przenieś do sekcji" }));
    await user.click(await screen.findByRole("option", { name: "Ukryte" }));
    await user.click(within(bar).getByRole("button", { name: "Przenieś" }));
    const dlg = await screen.findByRole("alertdialog");
    expect(dlg).toHaveTextContent("Przenieść 160 ofert do „Ukryta”?");
    expect(dlg).toHaveTextContent("także z innych stron");
    await user.click(within(dlg).getByRole("button", { name: "Anuluj" }));
    expect(requests.some((r) => r.url.pathname.endsWith("/offers/bulk"))).toBe(false);

    await user.click(within(bar).getByRole("combobox", { name: "Przenieś do sekcji" }));
    await user.click(await screen.findByRole("option", { name: "Ukryte" }));
    await user.click(within(bar).getByRole("button", { name: "Przenieś" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Tak" }));
    await waitFor(() => {
      const bulk = requests.find((r) => r.url.pathname.endsWith("/offers/bulk"));
      expect(bulk?.body).toMatchObject({ status: "hidden" });
      expect((bulk?.body as { uids: string[] }).uids).toHaveLength(160);
    });
    expect(await screen.findByText("Zmieniono 160 ofert")).toBeInTheDocument();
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
    await waitFor(() => expect(requests).toContainEqual(expect.objectContaining({
      method: "PATCH", body: { status: "applied", applied_cv: "cv1" },
    })));
    expect(await screen.findByText("Aplikowano z CV „Data”")).toBeInTheDocument();
  });
});

describe("pobieranie ofert", () => {
  it("start pobierania, postęp, a po zakończeniu z nowymi ofertami – widok „Nowe” (z tymi samymi filtrami)", async () => {
    let polls = 0;
    server.use(http.get(api("/scrape/status"), () => {
      polls += 1;
      if (polls === 1) return HttpResponse.json(idleJob);
      if (polls === 2) return HttpResponse.json({ ...idleJob, running: true, current: "justjoin.it", done: 1, total: 2 });
      return HttpResponse.json({ ...idleJob, stats: { justjoin: { found: 10, new: 2 } } });
    }));
    const { user, location } = await renderOffers("/offers/active?q=sql&page=1");
    await user.click(screen.getByRole("button", { name: /Pobierz nowe oferty/ }));
    expect(requests).toContainEqual(expect.objectContaining({ method: "POST", body: {} }));
    expect(await screen.findByText(/Pobieram|Uruchamiam/)).toBeInTheDocument();
    expect(await screen.findByText(/Gotowe – 2 nowych ofert/, {}, { timeout: 5000 })).toBeInTheDocument();
    await waitFor(() => expect(location()).toBe("/offers/fresh?q=sql"));
  });
});
