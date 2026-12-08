/**
 * Informations d'un morceau (artiste, titre, pochette) pour l'incrustation du lecteur.
 *
 * Source principale : les tags ID3v2 en tête du fichier (MP3), lus par une
 * requête Range de quelques centaines de Ko. Pas de repli sur le nom du
 * fichier : sans tags lisibles on n'affiche rien (et on le dit dans la console).
 * Rien ici ne doit jamais lever : l'incrustation est un confort, la musique prime.
 */

const LECTURE_INITIALE = 256 * 1024;
const LECTURE_MAX = 4 * 1024 * 1024; // une pochette plus lourde est ignorée

function decoder(octets, encodage) {
  // 0 = latin1, 1 = UTF-16 avec BOM, 2 = UTF-16BE, 3 = UTF-8
  const noms = ["iso-8859-1", "utf-16", "utf-16be", "utf-8"];
  let texte = new TextDecoder(noms[encodage] ?? "utf-8").decode(octets);
  // eslint-disable-next-line no-control-regex
  texte = texte.replace(/\u0000+$/g, "").replace(/\u0000/g, " / ");
  return texte.trim();
}

/** Position de la fin d'une chaîne terminée par un zéro (1 ou 2 octets). */
function finChaine(o, debut, encodage) {
  const large = encodage === 1 || encodage === 2;
  for (let i = debut; i < o.length - (large ? 1 : 0); i += large ? 2 : 1) {
    if (o[i] === 0 && (!large || o[i + 1] === 0)) return i;
  }
  return o.length;
}

function entier28(o, i) {
  return ((o[i] & 0x7f) << 21) | ((o[i + 1] & 0x7f) << 14) | ((o[i + 2] & 0x7f) << 7) | (o[i + 3] & 0x7f);
}

/** Taille totale (en-tête compris) d'un tag ID3v2 d'après ses 10 premiers octets, ou 0. */
export function tailleTagId3(o) {
  if (o.length < 10 || o[0] !== 0x49 || o[1] !== 0x44 || o[2] !== 0x33) return 0;
  return 10 + entier28(o, 6);
}

/**
 * Lit titre, artiste et pochette d'un tag ID3v2.2/2.3/2.4.
 * @param {Uint8Array} o octets du début du fichier
 * @returns {{titre:string, artiste:string, image:{octets:Uint8Array,type:string}|null}|null}
 */
export function lireId3(o) {
  const total = tailleTagId3(o);
  if (!total) return null;
  const version = o[3];
  if (![2, 3, 4].includes(version)) return null;
  const drapeaux = o[5];
  let pos = 10;
  if (version >= 3 && drapeaux & 0x40) {
    // en-tête étendu
    pos += version === 4 ? entier28(o, 10) : 4 + ((o[10] << 24) | (o[11] << 16) | (o[12] << 8) | o[13]);
  }
  const fin = Math.min(total, o.length);
  const idLen = version === 2 ? 3 : 4;
  const enteteLen = version === 2 ? 6 : 10;
  const res = { titre: "", artiste: "", image: null };

  while (pos + enteteLen <= fin) {
    const id = String.fromCharCode(...o.subarray(pos, pos + idLen));
    if (!/^[A-Z0-9]+$/.test(id)) break; // remplissage
    let taille;
    if (version === 2) taille = (o[pos + 3] << 16) | (o[pos + 4] << 8) | o[pos + 5];
    else if (version === 3) taille = ((o[pos + 4] << 24) | (o[pos + 5] << 16) | (o[pos + 6] << 8) | o[pos + 7]) >>> 0;
    else taille = entier28(o, pos + 4);
    const debut = pos + enteteLen;
    if (taille <= 0 || debut + taille > o.length) break; // trame tronquée : on s'arrête là
    const corps = o.subarray(debut, debut + taille);
    pos = debut + taille;

    if (id === "TIT2" || id === "TT2") res.titre = decoder(corps.subarray(1), corps[0]);
    else if (id === "TPE1" || id === "TP1") res.artiste = decoder(corps.subarray(1), corps[0]);
    else if ((id === "APIC" || id === "PIC") && !res.image) {
      const enc = corps[0];
      let i = 1;
      let type;
      if (id === "PIC") {
        const fmt = String.fromCharCode(...corps.subarray(1, 4)).toLowerCase();
        type = fmt === "png" ? "image/png" : "image/jpeg";
        i = 4;
      } else {
        const f = finChaine(corps, 1, 0);
        type = String.fromCharCode(...corps.subarray(1, f)).toLowerCase() || "image/jpeg";
        if (!type.includes("/")) type = `image/${type}`;
        i = f + 1;
      }
      i += 1; // type d'image
      i = finChaine(corps, i, enc);
      i += enc === 1 || enc === 2 ? 2 : 1; // description
      if (i < corps.length) res.image = { octets: corps.subarray(i), type };
    }
  }
  return res.titre || res.artiste || res.image ? res : null;
}

async function lireOctets(url, jusqua, signal) {
  const rep = await fetch(url, { headers: { Range: `bytes=0-${jusqua - 1}` }, signal });
  if (!rep.ok) throw new Error(`HTTP ${rep.status}`);
  return new Uint8Array(await rep.arrayBuffer());
}

/**
 * Infos d'un morceau d'après ses tags ID3, ou `null` si illisibles (CORS, format, pas de tag).
 * @returns {Promise<{artiste:string, titre:string, pochette:string|null}|null>} `pochette` = URL d'objet à révoquer.
 */
export async function infosMorceau(url, { signal } = {}) {
  try {
    let o = await lireOctets(url, LECTURE_INITIALE, signal);
    const total = tailleTagId3(o);
    if (total > o.length && total <= LECTURE_MAX) o = await lireOctets(url, total, signal);
    const tags = lireId3(o);
    if (!tags || (!tags.titre && !tags.artiste)) {
      console.warn("[lecteur] aucun tag ID3 (titre/artiste) exploitable :", url);
      return null;
    }
    return {
      artiste: tags.artiste,
      titre: tags.titre,
      pochette: tags.image ? URL.createObjectURL(new Blob([tags.image.octets], { type: tags.image.type })) : null,
    };
  } catch (e) {
    if (e?.name !== "AbortError") console.warn("[lecteur] lecture des tags impossible (CORS ?) :", url, e);
    return null;
  }
}
