import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { makeConfig } from "@/test/fixtures";
import { renderWithProviders } from "@/test/render";
import { api, requests, server } from "@/test/server";
import { SettingsDialog } from "@/features/settings/components/SettingsDialog";

const savedBody = () => requests.find((r) => r.method === "PUT")?.body as Record<string, unknown> | undefined;

async function openSettings() {
  const onClose = vi.fn();
  const r = renderWithProviders(<SettingsDialog open onClose={onClose} />);
  const dialog = await screen.findByRole("dialog");
  await within(dialog).findByDisplayValue("Data"); // formularz wczytany z /api/config
  return { ...r, dialog, onClose };
}

describe("SettingsDialog", () => {
  it("wczytuje config do formularza", async () => {
    const { dialog } = await openSettings();
    expect(within(dialog).getByDisplayValue(/C#\|\.NET/)).toBeInTheDocument();
    expect(within(dialog).getByDisplayValue("Polska")).toBeInTheDocument();
    expect(within(dialog).getByRole("switch", { name: "justjoin.it" })).toBeChecked();
  });

  it("zapis wysyła zmiany i zamyka dialog", async () => {
    const { user, dialog, onClose } = await openSettings();
    const keywords = within(dialog).getByDisplayValue(/C#\|\.NET/);
    await user.clear(keywords);
    await user.type(keywords, "SQL{enter}Excel");
    await user.click(within(dialog).getByRole("switch", { name: "justjoin.it" }));
    await user.click(within(dialog).getByRole("switch", { name: /Pokazuj okno przeglądarki/ }));
    await user.click(within(dialog).getByRole("button", { name: "Zapisz" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(savedBody()).toMatchObject({
      keywords: ["SQL", "Excel"], headless: false,
      sources: { justjoin: { enabled: false }, solidjobs: { enabled: false } },
    });
    expect(await screen.findByText("Zapisano ustawienia")).toBeInTheDocument();
  });

  it("Anuluj nie zapisuje", async () => {
    const { user, dialog, onClose } = await openSettings();
    await user.click(within(dialog).getByRole("button", { name: "Anuluj" }));
    expect(onClose).toHaveBeenCalled();
    expect(savedBody()).toBeUndefined();
  });

  it("profile CV: dodanie nowego i dopisanie umiejętności z treści CV", async () => {
    const { user, dialog } = await openSettings();
    await user.click(within(dialog).getByRole("button", { name: /Dodaj profil/ }));
    expect(within(dialog).getByDisplayValue("CV 2")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: /Wyciągnij umiejętności/ }));
    await user.type(within(dialog).getByPlaceholderText(/Wklej tutaj tekst/), "Python, SQL, Power BI");
    await user.click(within(dialog).getByRole("button", { name: /Dopisz znalezione/ }));
    // profil 1 miał już SQL -> dopisane tylko nowe
    expect(await screen.findByText("Dopisano: Python, Power BI")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Zapisz" }));
    await waitFor(() => expect(savedBody()).toBeDefined());
    const cv = savedBody()!.cv_profiles as { name: string; skills: string[] }[];
    expect(cv.map((p) => p.name)).toEqual(["Data", "CV 2"]);
    expect(cv[0].skills).toEqual(["SQL", "Python", "Power BI"]);
  });

  it("limit 20 profili CV", async () => {
    server.use(http.get(api("/config"), () => HttpResponse.json(makeConfig({
      cv_profiles: Array.from({ length: 19 }, (_, i) => ({
        id: `p${i}`, name: i === 0 ? "Data" : `CV ${i}`, roles: [], skills: [], years: 0, level: "junior" as const,
      })),
    }))));
    const { user, dialog } = await openSettings();
    expect(within(dialog).getByText("19/20")).toBeInTheDocument();
    const add = within(dialog).getByRole("button", { name: /Dodaj profil/ });
    await user.click(add);
    expect(within(dialog).getByText("20/20")).toBeInTheDocument();
    expect(add).toBeDisabled();
  });
});

describe("SettingsDialog – pliki CV", () => {
  const pdf = (name = "Moje CV.pdf") => new File(["%PDF-1.4 python sql"], name, { type: "application/pdf" });

  it("wgranie pliku do profilu: wysyła plik, pokazuje go i dopisuje rozpoznane umiejętności", async () => {
    const { user, dialog } = await openSettings();
    await user.upload(within(dialog).getByLabelText("Plik CV dla profilu Data"), pdf());

    const upload = await waitFor(() => {
      const r = requests.find((x) => x.method === "POST" && x.url.pathname === "/api/cv/cv1/file");
      expect(r).toBeDefined();
      return r!;
    });
    expect(upload.body).toEqual({ file: { name: "Moje CV.pdf", size: 19 } });
    expect(await within(dialog).findByText("Moje CV.pdf")).toBeInTheDocument();
    expect(within(dialog).getByRole("link", { name: "Pobierz Moje CV.pdf" })).toHaveAttribute("href", "/api/cv/cv1/file");
    // profil miał SQL – dopisane tylko nowe, bez duplikatów
    expect(within(dialog).getByDisplayValue("SQL Python Docker")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Zapisz" }));
    await waitFor(() => expect(savedBody()).toBeDefined());
    expect((savedBody()!.cv_profiles as { skills: string[] }[])[0].skills).toEqual(["SQL", "Python", "Docker"]);
  });

  it("„Dodaj CV z pliku” tworzy nowy profil z nazwą pliku", async () => {
    const { user, dialog } = await openSettings();
    await user.upload(within(dialog).getByLabelText("Dodaj CV z pliku"), pdf("Frontend Developer.docx"));
    expect(await within(dialog).findByDisplayValue("Frontend Developer")).toBeInTheDocument();
    const newProfile = within(dialog).getByRole("group", { name: /Profil CV 2: Frontend Developer/ });
    expect(within(newProfile).getByText("Frontend Developer.docx")).toBeInTheDocument();
    expect(within(newProfile).getByDisplayValue("Python SQL Docker")).toBeInTheDocument();
    const id = requests.find((x) => x.method === "POST" && x.url.pathname.startsWith("/api/cv/"))!.url.pathname.split("/")[3];
    expect(id).not.toBe("cv1");

    await user.click(within(dialog).getByRole("button", { name: "Zapisz" }));
    await waitFor(() => expect(savedBody()).toBeDefined());
    expect((savedBody()!.cv_profiles as { id: string; name: string }[]).map((p) => [p.id, p.name]))
      .toEqual([["cv1", "Data"], [id, "Frontend Developer"]]);
  });

  it("zły typ pliku -> błąd, profil bez zmian", async () => {
    const { dialog } = await openSettings();
    const input = within(dialog).getByLabelText("Plik CV dla profilu Data") as HTMLInputElement;
    // pomijamy filtr `accept` przeglądarki, żeby sprawdzić walidację po stronie serwera
    await userEvent.setup({ applyAccept: false }).upload(input, new File(["MZ"], "virus.exe"));
    expect(await screen.findByText(/Nie wgrano pliku: nieobsługiwany typ pliku/)).toBeInTheDocument();
    expect(within(dialog).queryByText("virus.exe")).not.toBeInTheDocument();
  });

  it("usunięcie pliku", async () => {
    server.use(http.get(api("/config"), () => HttpResponse.json(makeConfig({
      cv_profiles: [{ id: "cv1", name: "Data", roles: [], skills: ["SQL"], years: 1, level: "junior",
        file: { name: "stare.pdf", size: 2048, uploaded: "2026-11-01T00:00:00Z" } }],
    }))));
    const { user, dialog } = await openSettings();
    expect(within(dialog).getByText("stare.pdf")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Usuń plik stare.pdf" }));
    await waitFor(() => expect(within(dialog).queryByText("stare.pdf")).not.toBeInTheDocument());
    expect(requests).toContainEqual(expect.objectContaining({ method: "DELETE" }));
    expect(within(dialog).getByText(/Brak pliku/)).toBeInTheDocument();
  });
});
