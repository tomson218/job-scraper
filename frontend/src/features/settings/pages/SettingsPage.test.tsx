import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { configKeys } from "@/features/settings/api/keys";
import type { Config } from "@/features/settings/types";
import { renderRoute } from "@/test/render";
import { db } from "@/test/server";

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

  it("zapis: config w cache TanStack Query ma nowe ustawienia, a profile CV zmienione w /cv nie zostają nadpisane", async () => {
    const { user, form, client } = await openSettings();
    // w międzyczasie ktoś zapisał profile CV (widok /cv) – zapis ustawień nie może ich cofnąć
    db.config = { ...db.config, cv_profiles: [{ id: "nowy", name: "Nowy profil", roles: [], skills: [], years: 0, level: "mid" }] };
    const keywords = within(form).getByDisplayValue(/C#\|\.NET/);
    await user.clear(keywords);
    await user.type(keywords, "SQL{enter}Excel");
    await user.click(within(form).getByRole("switch", { name: "justjoin.it" }));
    await user.click(within(form).getByRole("switch", { name: /Pokazuj okno przeglądarki/ }));
    await user.click(within(form).getByRole("button", { name: "Zapisz" }));

    expect(await screen.findByText("Zapisano ustawienia")).toBeInTheDocument();
    const saved = client.getQueryData<Config>(configKeys.all)!;
    expect(saved).toMatchObject({ keywords: ["SQL", "Excel"], headless: false });
    expect(saved.sources.justjoin.enabled).toBe(false);
    expect(saved.cv_profiles.map((p) => p.name)).toEqual(["Nowy profil"]);
  });

  it("„Cofnij zmiany” przywraca formularz bez zapisu", async () => {
    const { user, form } = await openSettings();
    const location = within(form).getByDisplayValue("Polska");
    await user.clear(location);
    await user.type(location, "Kraków");
    await user.click(within(form).getByRole("button", { name: /Cofnij zmiany/ }));
    expect(within(form).getByDisplayValue("Polska")).toBeInTheDocument();
    expect(db.config.location).toBe("Polska"); // nic nie zapisano
  });

  it("historia pobrań i regiony z /api/meta", async () => {
    const { form } = await openSettings();
    expect(within(form).getByText("Jeszcze nic nie pobierano.")).toBeInTheDocument();
    expect(within(form).getByRole("checkbox", { name: "świętokrzyskie" })).toBeChecked();
  });
});
