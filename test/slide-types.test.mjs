import test from "node:test";
import assert from "node:assert/strict";
import { TYPES, getType, metaParDefaut, normaliserSlide } from "../src/core/slide-types.js";

test("« Composition 2 colonnes » est un type à part entière", () => {
  const t = getType("composition2");
  assert.equal(t.slug, "composition2");
  assert.equal(t.nom, "Composition 2 colonnes");
  assert.ok(TYPES.some((x) => x.slug === "composition2"));
});

test("« Composition 2 colonnes inversée » : mêmes champs et mêmes valeurs par défaut", () => {
  assert.equal(getType("composition2inv").nom, "Composition 2 colonnes inversée");
  assert.deepEqual(getType("composition2inv").champs, getType("composition2").champs);
  assert.deepEqual(metaParDefaut("composition2inv"), metaParDefaut("composition2"));
});

test("composition2 : mêmes champs que la composition, sans opacité, couleur de fond conservée", () => {
  const classique = getType("default").champs.filter((c) => c !== "opacity");
  assert.deepEqual(getType("composition2").champs, [...classique, "accentColor"]);
  const meta = metaParDefaut("composition2");
  assert.ok(!("opacity" in meta));
  assert.equal(meta.backgroundColor, "#000000");
  assert.equal(normaliserSlide({ type: "composition2", meta: {} }).meta.color, "#FFFFFF");
  // Couleur de la barre sous le titre : jaune par défaut, y compris pour un slide déjà enregistré sans ce réglage.
  assert.equal(normaliserSlide({ type: "composition2inv", meta: {} }).meta.accentColor, "#EAB234");
  assert.equal(normaliserSlide({ type: "composition2", meta: { accentColor: "#2962FF" } }).meta.accentColor, "#2962FF");
});
