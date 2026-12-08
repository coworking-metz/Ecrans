import test from "node:test";
import assert from "node:assert/strict";
import {
  TYPES,
  getType,
  metaParDefaut,
  normaliserSlide,
  pointFocal,
  versObjectPosition,
} from "../src/core/slide-types.js";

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
  assert.deepEqual(getType("composition2").champs, [...classique, "accentColor", "objectPosition"]);
  const meta = metaParDefaut("composition2");
  assert.ok(!("opacity" in meta));
  assert.equal(meta.backgroundColor, "#000000");
  assert.equal(normaliserSlide({ type: "composition2", meta: {} }).meta.color, "#FFFFFF");
  // Couleur de la barre sous le titre : jaune par défaut, y compris pour un slide déjà enregistré sans ce réglage.
  assert.equal(normaliserSlide({ type: "composition2inv", meta: {} }).meta.accentColor, "#EAB234");
  assert.equal(normaliserSlide({ type: "composition2", meta: { accentColor: "#2962FF" } }).meta.accentColor, "#2962FF");
});

test("point focal : lecture tolérante, écriture arrondie", () => {
  assert.deepEqual(pointFocal("35% 20%"), { x: 35, y: 20 });
  assert.deepEqual(pointFocal("12.5% 99%"), { x: 12.5, y: 99 });
  // Valeurs illisibles ou hors bornes : centre, ou borne la plus proche.
  assert.deepEqual(pointFocal(""), { x: 50, y: 50 });
  assert.deepEqual(pointFocal("center top"), { x: 50, y: 50 });
  assert.deepEqual(pointFocal("150% -10%"), { x: 100, y: 0 });
  assert.equal(versObjectPosition({ x: 34.6, y: 20.2 }), "35% 20%");
  assert.equal(versObjectPosition({ x: -5, y: 140 }), "0% 100%");
  // Un slide déjà enregistré, sans ce réglage, est centré.
  assert.equal(normaliserSlide({ type: "composition2", meta: {} }).meta.objectPosition, "50% 50%");
});
