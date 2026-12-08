import test from "node:test";
import assert from "node:assert/strict";
import { lireId3, tailleTagId3 } from "../src/core/morceau.js";

const synchsafe = (n) => [(n >> 21) & 127, (n >> 14) & 127, (n >> 7) & 127, n & 127];
const texte = (s) => [3, ...Buffer.from(s, "utf8")]; // encodage UTF-8
function trame(id, corps) {
  const n = corps.length;
  return [...Buffer.from(id), ...synchsafe(n), 0, 0, ...corps];
}
function tag(trames) {
  const corps = trames.flat();
  return Uint8Array.from([0x49, 0x44, 0x33, 4, 0, 0, ...synchsafe(corps.length), ...corps]);
}

test("lit titre, artiste et pochette d'un ID3v2.4", () => {
  const image = [1, 2, 3, 4];
  const apic = [3, ...Buffer.from("image/jpeg"), 0, 3, ...Buffer.from("couv"), 0, ...image];
  const o = tag([trame("TIT2", texte("Été indien")), trame("TPE1", texte("Joe Dassin")), trame("APIC", apic)]);
  const r = lireId3(o);
  assert.equal(r.titre, "Été indien");
  assert.equal(r.artiste, "Joe Dassin");
  assert.equal(r.image.type, "image/jpeg");
  assert.deepEqual([...r.image.octets], image);
  assert.equal(tailleTagId3(o), o.length);
});

test("sans tag ID3, renvoie null", () => {
  assert.equal(lireId3(new Uint8Array(64)), null);
});

test("tag tronqué : garde ce qui est lisible", () => {
  const o = tag([trame("TIT2", texte("Titre")), trame("APIC", new Array(500).fill(7))]);
  const r = lireId3(o.subarray(0, 40));
  assert.equal(r.titre, "Titre");
  assert.equal(r.image, null);
});
