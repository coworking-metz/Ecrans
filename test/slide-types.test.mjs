import test from "node:test";
import assert from "node:assert/strict";
import { TYPES, getType, metaParDefaut, normaliserSlide } from "../src/core/slide-types.js";

test("« Composition 2 colonnes » est un type à part entière", () => {
  const t = getType("composition2");
  assert.equal(t.slug, "composition2");
  assert.equal(t.nom, "Composition 2 colonnes");
  assert.ok(TYPES.some((x) => x.slug === "composition2"));
});

test("composition2 : mêmes champs que la composition, sans opacité, couleur de fond conservée", () => {
  const classique = getType("default").champs.filter((c) => c !== "opacity");
  assert.deepEqual(getType("composition2").champs, classique);
  const meta = metaParDefaut("composition2");
  assert.ok(!("opacity" in meta));
  assert.equal(meta.backgroundColor, "#000000");
  assert.equal(normaliserSlide({ type: "composition2", meta: {} }).meta.color, "#FFFFFF");
});
