/**
 * Durée de session : 6 mois, avec renouvellement silencieux du jeton OAuth.
 *
 * Le jeton WordPress expire vite (1 h), la session mémorisée dure 6 mois : tant
 * qu'elle est valide, un jeton expiré est renouvelé en repassant par WordPress
 * (qui ne demande rien si son propre cookie est vivant) au lieu de redemander
 * une connexion.
 */

import { beforeEach, describe, expect, test, vi } from "vitest";

const JOUR = 24 * 3600 * 1000;

async function charger() {
  vi.resetModules();
  return import("@/core/auth.js");
}

function memoriser(extra) {
  localStorage.setItem(
    "auth_wp",
    JSON.stringify({ token: "t", name: "Gilles", avatar: "", expires: Date.now() + 3600e3, until: Date.now() + 180 * JOUR, ...extra })
  );
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.spyOn(console, "error").mockImplementation(() => {}); // « navigation non implémentée » de jsdom
});

describe("session de 6 mois", () => {
  test("jeton valide : session renvoyée, aucune redirection", async () => {
    memoriser();
    const { checkAuth } = await charger();
    expect((await checkAuth()).name).toBe("Gilles");
    expect(sessionStorage.getItem("oauth_state")).toBeNull();
  });

  test("jeton expiré, session valide : renouvellement silencieux via WordPress", async () => {
    memoriser({ expires: Date.now() - 1000 });
    const { checkAuth } = await charger();
    expect(await checkAuth()).toBeNull();
    expect(sessionStorage.getItem("oauth_state")).toBeTruthy(); // login() a démarré
    expect(sessionStorage.getItem("oauth_silencieux")).toBeTruthy();
  });

  test("pas de boucle : un renouvellement tenté à l'instant n'est pas relancé", async () => {
    memoriser({ expires: Date.now() - 1000 });
    sessionStorage.setItem("oauth_silencieux", String(Date.now()));
    const { checkAuth } = await charger();
    expect(await checkAuth()).toBeNull();
    expect(sessionStorage.getItem("oauth_state")).toBeNull(); // pas de nouvelle redirection
  });

  test("session de plus de 6 mois : oubliée, on redemande la connexion", async () => {
    memoriser({ expires: Date.now() - 1000, until: Date.now() - 1000 });
    const { checkAuth } = await charger();
    expect(await checkAuth()).toBeNull();
    expect(sessionStorage.getItem("oauth_state")).toBeNull();
    expect(localStorage.getItem("auth_wp")).toBeNull();
  });

  test("ancienne session sans `until` : valable tant que son jeton l'est", async () => {
    memoriser({ until: undefined });
    const { checkAuth } = await charger();
    expect(await checkAuth()).not.toBeNull();
  });
});
