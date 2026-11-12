import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderRoute } from "@/test/render";
import { requests } from "@/test/server";

const savedBody = () => requests.find((r) => r.method === "PUT")?.body as Record<string, unknown> | undefined;

async function openSettings() {
  const r = renderRoute("/settings");
  const form = (await screen.findByDisplayValue(/C#\|\.NET/)).closest("form")!; // formularz wczytany z /api/config
  return { ...r, form };
}

describe("widok /settings", () => {
  it("wczytuje config do formularza (bez sekcji CV – ta jest w /cv)", async () => {
    const { form } = await openSettings();
    expect(within(form).getByDisplayValue("Polska")).toBeInTheDocument();
    expect(within(form).getByRole("switch", { name: "justjoin.it" })).toBeChecked();
    expect(within(form).queryByText(/Profile CV/)).not.toBeInTheDocument();
  });

  it("zapis wysyła zmienione ustawienia i NIE wysyła profili CV (nie nadpisuje widoku /cv)", async () => {
    const { user, form } = await openSettings();
    const keywords = within(form).getByDisplayValue(/C#\|\.NET/);
    await user.clear(keywords);
    await user.type(keywords, "SQL{enter}Excel");
    await user.click(within(form).getByRole("switch", { name: "justjoin.it" }));
    await user.click(within(form).getByRole("switch", { name: /Pokazuj okno przeglądarki/ }));
    await user.click(within(form).getByRole("button", { name: "Zapisz" }));

    await waitFor(() => expect(savedBody()).toBeDefined());
    expect(savedBody()).toMatchObject({
      keywords: ["SQL", "Excel"], headless: false,
      sources: { justjoin: { enabled: false }, solidjobs: { enabled: false } },
    });
    expect(savedBody()).not.toHaveProperty("cv_profiles");
    expect(await screen.findByText("Zapisano ustawienia")).toBeInTheDocument();
  });

  it("„Cofnij zmiany” przywraca formularz bez zapisu", async () => {
    const { user, form } = await openSettings();
    const location = within(form).getByDisplayValue("Polska");
    await user.clear(location);
    await user.type(location, "Kraków");
    await user.click(within(form).getByRole("button", { name: /Cofnij zmiany/ }));
    expect(within(form).getByDisplayValue("Polska")).toBeInTheDocument();
    expect(savedBody()).toBeUndefined();
  });

  it("historia pobrań i regiony z /api/meta", async () => {
    const { form } = await openSettings();
    expect(within(form).getByText("Jeszcze nic nie pobierano.")).toBeInTheDocument();
    expect(within(form).getByRole("checkbox", { name: "świętokrzyskie" })).toBeChecked();
  });
});
