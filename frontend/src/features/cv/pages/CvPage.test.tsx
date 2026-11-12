import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { makeConfig } from "@/test/fixtures";
import { renderRoute } from "@/test/render";
import { api, requests, server } from "@/test/server";

const savedBody = () => requests.find((r) => r.method === "PUT")?.body as Record<string, unknown> | undefined;
const pdf = (name = "Moje CV.pdf") => new File(["%PDF-1.4 python sql"], name, { type: "application/pdf" });

async function openCv() {
  const r = renderRoute("/cv");
  const form = (await screen.findByDisplayValue("Data")).closest("form")!; // profile wczytane z /api/config
  return { ...r, form };
}

describe("widok /cv – profile CV", () => {
  it("zapisuje TYLKO profile CV (reszta ustawień bez zmian)", async () => {
    const { user, form } = await openCv();
    await user.click(within(form).getByRole("button", { name: /Dodaj profil/ }));
    expect(within(form).getByDisplayValue("CV 2")).toBeInTheDocument();
    await user.click(within(form).getByRole("button", { name: "Zapisz" }));
    await waitFor(() => expect(savedBody()).toBeDefined());
    expect(Object.keys(savedBody()!)).toEqual(["cv_profiles"]);
    expect((savedBody()!.cv_profiles as { name: string }[]).map((p) => p.name)).toEqual(["Data", "CV 2"]);
    expect(await screen.findByText("Zapisano profile CV")).toBeInTheDocument();
  });

  it("dopisanie umiejętności z wklejonej treści CV (bez duplikatów)", async () => {
    const { user, form } = await openCv();
    await user.click(within(form).getByRole("button", { name: /Wyciągnij umiejętności/ }));
    await user.type(within(form).getByPlaceholderText(/Wklej tutaj tekst/), "Python, SQL, Power BI");
    await user.click(within(form).getByRole("button", { name: /Dopisz znalezione/ }));
    expect(await screen.findByText("Dopisano: Python, Power BI")).toBeInTheDocument();
  });

  it("limit 20 profili", async () => {
    server.use(http.get(api("/config"), () => HttpResponse.json(makeConfig({
      cv_profiles: Array.from({ length: 19 }, (_, i) => ({
        id: `p${i}`, name: i === 0 ? "Data" : `CV ${i}`, roles: [], skills: [], years: 0, level: "junior" as const,
      })),
    }))));
    const { user, form } = await openCv();
    expect(within(form).getByText("19/20")).toBeInTheDocument();
    const add = within(form).getByRole("button", { name: /Dodaj profil/ });
    await user.click(add);
    expect(within(form).getByText("20/20")).toBeInTheDocument();
    expect(add).toBeDisabled();
  });

  it("„Cofnij zmiany” przywraca profile bez zapisu", async () => {
    const { user, form } = await openCv();
    await user.click(within(form).getByRole("button", { name: /Dodaj profil/ }));
    await user.click(within(form).getByRole("button", { name: /Cofnij zmiany/ }));
    expect(within(form).queryByDisplayValue("CV 2")).not.toBeInTheDocument();
    expect(savedBody()).toBeUndefined();
  });
});

describe("widok /cv – pliki CV", () => {
  it("wgranie pliku do profilu: wysyła plik, pokazuje go i dopisuje rozpoznane umiejętności", async () => {
    const { user, form } = await openCv();
    await user.upload(within(form).getByLabelText("Plik CV dla profilu Data"), pdf());

    const upload = await waitFor(() => {
      const r = requests.find((x) => x.method === "POST" && x.url.pathname === "/api/cv/cv1/file");
      expect(r).toBeDefined();
      return r!;
    });
    expect(upload.body).toEqual({ file: { name: "Moje CV.pdf", size: 19 } });
    expect(await within(form).findByText("Moje CV.pdf")).toBeInTheDocument();
    expect(within(form).getByRole("link", { name: "Pobierz Moje CV.pdf" })).toHaveAttribute("href", "/api/cv/cv1/file");
    expect(within(form).getByDisplayValue("SQL Python Docker")).toBeInTheDocument(); // SQL już był

    await user.click(within(form).getByRole("button", { name: "Zapisz" }));
    await waitFor(() => expect(savedBody()).toBeDefined());
    expect((savedBody()!.cv_profiles as { skills: string[] }[])[0].skills).toEqual(["SQL", "Python", "Docker"]);
  });

  it("„Dodaj CV z pliku” tworzy nowy profil z nazwą pliku", async () => {
    const { user, form } = await openCv();
    await user.upload(within(form).getByLabelText("Dodaj CV z pliku"), pdf("Frontend Developer.docx"));
    expect(await within(form).findByDisplayValue("Frontend Developer")).toBeInTheDocument();
    const profile = within(form).getByRole("group", { name: /Profil CV 2: Frontend Developer/ });
    expect(within(profile).getByText("Frontend Developer.docx")).toBeInTheDocument();
    expect(within(profile).getByDisplayValue("Python SQL Docker")).toBeInTheDocument();
  });

  it("zły typ pliku -> błąd, profil bez zmian", async () => {
    const { form } = await openCv();
    const input = within(form).getByLabelText("Plik CV dla profilu Data") as HTMLInputElement;
    // pomijamy filtr `accept` przeglądarki, żeby sprawdzić walidację po stronie serwera
    await userEvent.setup({ applyAccept: false }).upload(input, new File(["MZ"], "virus.exe"));
    expect(await screen.findByText(/Nie wgrano pliku: nieobsługiwany typ pliku/)).toBeInTheDocument();
    expect(within(form).queryByText("virus.exe")).not.toBeInTheDocument();
  });

  it("usunięcie pliku", async () => {
    server.use(http.get(api("/config"), () => HttpResponse.json(makeConfig({
      cv_profiles: [{ id: "cv1", name: "Data", roles: [], skills: ["SQL"], years: 1, level: "junior",
        file: { name: "stare.pdf", size: 2048, uploaded: "2026-11-01T00:00:00Z" } }],
    }))));
    const { user, form } = await openCv();
    expect(within(form).getByText("stare.pdf")).toBeInTheDocument();
    await user.click(within(form).getByRole("button", { name: "Usuń plik stare.pdf" }));
    await waitFor(() => expect(within(form).queryByText("stare.pdf")).not.toBeInTheDocument());
    expect(requests).toContainEqual(expect.objectContaining({ method: "DELETE" }));
    expect(within(form).getByText(/Brak pliku/)).toBeInTheDocument();
  });
});
