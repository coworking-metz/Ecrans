/** Explorateur audio : cases « tout / aucun » et sélection conservée entre dossiers. */

import { describe, expect, test, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";

const contenu = {
  "": {
    prefixe: "",
    dossiers: [{ prefixe: "noel/", nom: "noel" }],
    fichiers: [
      { cle: "a.mp3", nom: "a.mp3", url: "u/a", taille: 1, audio: true },
      { cle: "b.mp3", nom: "b.mp3", url: "u/b", taille: 1, audio: true },
    ],
  },
  "noel/": {
    prefixe: "noel/",
    dossiers: [],
    fichiers: [{ cle: "noel/c.mp3", nom: "c.mp3", url: "u/c", taille: 1, audio: true }],
  },
};

vi.mock("@/core/api.js", () => ({
  audio: { list: vi.fn(async (p) => contenu[p ?? ""]), upload: vi.fn(), mkdir: vi.fn(), remove: vi.fn(), urls: vi.fn() },
}));

import NavigateurAudio from "@/components/audio/NavigateurAudio.vue";

const derniere = (w) => w.emitted("change").at(-1)[0];

describe("NavigateurAudio : tout / aucun", () => {
  test("coche tout le dossier, puis décoche tout", async () => {
    const w = mount(NavigateurAudio, { props: { modeSelection: true } });
    await flushPromises();

    const entete = w.find("thead input[type=checkbox]");
    await entete.setValue(true);
    expect(derniere(w)).toEqual({ prefixes: ["noel/"], cles: ["a.mp3", "b.mp3"] });
    expect(w.find("thead").text()).toContain("Aucun");

    await entete.setValue(false);
    expect(derniere(w)).toEqual({ prefixes: [], cles: [] });
    expect(w.find("thead").text()).toContain("Tout sélectionner");
  });

  test("sélection partielle : case intermédiaire, « tout » complète la sélection", async () => {
    const w = mount(NavigateurAudio, { props: { modeSelection: true } });
    await flushPromises();

    await w.findAll("tbody input[type=checkbox]")[1].setValue(true); // a.mp3
    const entete = w.find("thead input[type=checkbox]");
    expect(entete.element.indeterminate).toBe(true);
    expect(entete.element.checked).toBe(false);

    await entete.setValue(true);
    expect(derniere(w).cles).toEqual(expect.arrayContaining(["a.mp3", "b.mp3"]));
    expect(derniere(w).prefixes).toEqual(["noel/"]);
  });

  test("la sélection d'un dossier survit à la navigation, et « tout » n'agit que sur le dossier affiché", async () => {
    const w = mount(NavigateurAudio, { props: { modeSelection: true } });
    await flushPromises();

    await w.find("thead input[type=checkbox]").setValue(true); // tout, à la racine
    await w.find("tbody a").trigger("click"); // entre dans noel/
    await flushPromises();

    const entete = w.find("thead input[type=checkbox]");
    expect(entete.element.checked).toBe(false); // rien n'est coché ICI
    await entete.setValue(true);
    expect(derniere(w).cles).toEqual(expect.arrayContaining(["a.mp3", "b.mp3", "noel/c.mp3"]));

    await entete.setValue(false); // « aucun » ici : les choix de la racine restent
    expect(derniere(w).cles).toEqual(["a.mp3", "b.mp3"]);
  });
});
