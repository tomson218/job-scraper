import { screen, waitFor, within } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { idleJob } from "@/test/fixtures";
import { renderWithProviders } from "@/test/render";
import { api, db, requests, server } from "@/test/server";
import App from "./App";

const offerItem = (company: string) => screen.getByText(company).closest("li")!;
const offerRequests = () => requests.filter((r) => r.method === "GET" && r.url.pathname.endsWith("/offers"));
const lastOfferParams = () => offerRequests().at(-1)!.url.searchParams;

async function renderApp() {
  const r = renderWithProviders(<App />);
  await screen.findByText("Alfa");
  return r;
}

describe("App – lista ofert", () => {
  it("pokazuje oferty, statystyki i liczniki zakładek z API", async () => {
    await renderApp();
    expect(screen.getByText(/4 ofert w bazie/)).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").filter((li) => li.dataset.uid)).toHaveLength(3);
    expect(screen.getByText("3 ofert")).toBeInTheDocument();
    expect(within(screen.getByRole("tab", { name: /Ulubione/ })).getByText("1")).toBeInTheDocument();
    expect(within(offerItem("Gamma")).getByText(/14\s000 PLN\/mies\./)).toBeInTheDocument();
  });

  it("zmiana zakładki pobiera oferty z nowym statusem", async () => {
    const { user } = await renderApp();
    await user.click(screen.getByRole("tab", { name: /Ulubione/ }));
    await waitFor(() => expect(lastOfferParams().get("status")).toBe("starred"));
    await waitFor(() => expect(screen.queryByText("Alfa")).not.toBeInTheDocument());
    expect(screen.getByText("Beta")).toBeInTheDocument();
  });

  it("wyszukiwarka wysyła frazę (z opóźnieniem, jedno zapytanie)", async () => {
    const { user } = await renderApp();
    const before = offerRequests().length;
    await user.type(screen.getByPlaceholderText(/Szukaj/), "python");
    await waitFor(() => expect(lastOfferParams().get("q")).toBe("python"));
    expect(offerRequests().length - before).toBe(1);
  });

  it("chip portalu filtruje po źródle", async () => {
    const { user } = await renderApp();
    await user.click(screen.getByRole("button", { name: /pracuj\.pl/ }));
    await waitFor(() => expect(lastOfferParams().get("sources")).toBe("pracuj"));
  });

  it("pusta baza -> zachęta do pobrania ofert", async () => {
    db.offers = [];
    renderWithProviders(<App />);
    expect(await screen.findByText("Pusto")).toBeInTheDocument();
  });

  it("błąd API -> komunikat zamiast listy", async () => {
    server.use(http.get(api("/offers"), () => HttpResponse.json({ error: "baza zablokowana" }, { status: 500 })));
    renderWithProviders(<App />);
    expect(await screen.findByText(/baza zablokowana/)).toBeInTheDocument();
  });
});

describe("App – akcje na ofertach", () => {
  it("gwiazdka: PATCH starred=1 i od razu widoczna zmiana", async () => {
    const { user } = await renderApp();
    const star = within(offerItem("Alfa")).getByRole("button", { name: "Ulubiona" });
    expect(star).toHaveAttribute("aria-pressed", "false");
    await user.click(star);
    expect(star).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(requests).toContainEqual(expect.objectContaining({ method: "PATCH", body: { starred: 1 } })));
  });

  it("odrzucenie usuwa ofertę z zakładki „Do przejrzenia”", async () => {
    const { user } = await renderApp();
    await user.click(within(offerItem("Alfa")).getByRole("button", { name: "Odrzuć (nie dla mnie)" }));
    await waitFor(() => expect(screen.queryByText("Alfa")).not.toBeInTheDocument());
    expect(await screen.findByText("Odrzucono")).toBeInTheDocument();
    expect(db.offers.find((o) => o.uid === "a")!.status).toBe("rejected");
  });

  it("nieudany zapis cofa zmianę i pokazuje błąd", async () => {
    server.use(http.patch(api("/offers/:uid"), () => HttpResponse.json({ error: "dysk pełny" }, { status: 500 })));
    const { user } = await renderApp();
    await user.click(within(offerItem("Alfa")).getByRole("button", { name: "Odrzuć (nie dla mnie)" }));
    expect(await screen.findByText(/Nie zapisano: dysk pełny/)).toBeInTheDocument();
    expect(screen.getByText("Alfa")).toBeInTheDocument();
  });

  it("notatka: zapis przez dialog", async () => {
    const { user } = await renderApp();
    await user.click(within(offerItem("Beta")).getByRole("button", { name: "Notatka" }));
    const dialog = await screen.findByRole("dialog");
    await user.type(within(dialog).getByRole("textbox"), "rozmowa w piątek");
    await user.click(within(dialog).getByRole("button", { name: "Zapisz" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(requests).toContainEqual(expect.objectContaining({ method: "PATCH", body: { note: "rozmowa w piątek" } }));
    expect(within(offerItem("Beta")).getByText("rozmowa w piątek")).toBeInTheDocument();
  });

  it("Shift+klik zaznacza zakres, akcja grupowa wysyła wszystkie uid", async () => {
    const { user } = await renderApp();
    const boxes = screen.getAllByRole("checkbox", { name: "Zaznacz ofertę" });
    await user.click(boxes[0]);
    await user.keyboard("{Shift>}");
    await user.click(boxes[2]);
    await user.keyboard("{/Shift}");
    const bar = screen.getByRole("toolbar", { name: "Akcje na zaznaczonych" });
    expect(within(bar).getByText("Zaznaczono: 3")).toBeInTheDocument();
    await user.click(within(bar).getByRole("button", { name: /Aplikowałem/ }));
    await waitFor(() => expect(requests).toContainEqual(expect.objectContaining({
      method: "POST", body: { status: "applied", uids: ["a", "b", "c"] },
    })));
    await waitFor(() => expect(screen.queryByRole("toolbar")).not.toBeInTheDocument());
  });

  it("Esc odznacza wszystko", async () => {
    const { user } = await renderApp();
    await user.click(screen.getAllByRole("checkbox", { name: "Zaznacz ofertę" })[0]);
    expect(screen.getByRole("toolbar")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("toolbar")).not.toBeInTheDocument();
  });

  it("„Wszystkie widoczne: ukryj” pyta o potwierdzenie; Anuluj nic nie wysyła", async () => {
    const { user } = await renderApp();
    await user.click(screen.getByRole("button", { name: "ukryj" }));
    const dlg = await screen.findByRole("alertdialog");
    expect(dlg).toHaveTextContent("Oznaczyć 3 widocznych ofert");
    await user.click(within(dlg).getByRole("button", { name: "Anuluj" }));
    expect(requests.some((r) => r.url.pathname.endsWith("/offers/bulk"))).toBe(false);

    await user.click(screen.getByRole("button", { name: "ukryj" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Tak" }));
    await waitFor(() => expect(requests).toContainEqual(expect.objectContaining({
      method: "POST", body: { status: "hidden", uids: ["a", "b", "c"] },
    })));
  });
});

describe("App – pobieranie ofert", () => {
  it("start pobierania, postęp, a po zakończeniu z nowymi ofertami – zakładka „Nowe”", async () => {
    let polls = 0;
    server.use(http.get(api("/scrape/status"), () => {
      polls += 1;
      // 1. odczyt przy starcie: bezczynny; potem: trwa; potem: koniec z 2 nowymi ofertami
      if (polls === 1) return HttpResponse.json(idleJob);
      if (polls === 2) return HttpResponse.json({ ...idleJob, running: true, current: "justjoin.it", done: 1, total: 2 });
      return HttpResponse.json({ ...idleJob, stats: { justjoin: { found: 10, new: 2 } } });
    }));
    const { user } = await renderApp();
    await user.click(screen.getByRole("button", { name: /Pobierz nowe oferty/ }));
    expect(requests).toContainEqual(expect.objectContaining({ method: "POST", body: {} }));
    expect(await screen.findByText(/Pobieram|Uruchamiam/)).toBeInTheDocument();
    expect(await screen.findByText(/Gotowe – 2 nowych ofert/, {}, { timeout: 5000 })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("tab", { name: /Nowe/ })).toHaveAttribute("aria-selected", "true"));
  });
});
