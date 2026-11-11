import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderWithProviders } from "@/test/render";
import { requests } from "@/test/server";
import { SettingsDialog } from "./SettingsDialog";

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

  it("limit 4 profili CV", async () => {
    const { user, dialog } = await openSettings();
    const add = within(dialog).getByRole("button", { name: /Dodaj profil/ });
    await user.click(add);
    await user.click(add);
    await user.click(add);
    expect(add).toBeDisabled();
  });
});
