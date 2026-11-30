<script setup>
/**
 * Explorateur de la bibliothèque audio (bucket S3).
 *
 * Deux usages :
 *  - gestion (page Audio) : déposer, créer des dossiers, supprimer ;
 *  - sélection (fiche écran) : cocher des dossiers et des fichiers, la
 *    sélection survit à la navigation d'un dossier à l'autre.
 */
import { computed, onMounted, reactive, ref } from "vue";
import { audio } from "@/core/api.js";
import { message, erreur } from "@/composables/messages.js";

const props = defineProps({
  /** Sans suppression ni coches de gestion : pour choisir des morceaux. */
  modeSelection: { type: Boolean, default: false },
});

const emit = defineEmits(["change"]);

const FORMATS = ".mp3,.m4a,.aac,.ogg,.oga,.opus,.wav,.flac,.weba";

const prefixe = ref("");
const dossiers = ref([]);
const fichiers = ref([]);
const chargement = ref(false);
const envoiEnCours = ref(false);
const champ = ref(null);

// Sélection : prefixe/clé → vrai. Conservée d'un dossier à l'autre.
const dossiersCoches = reactive(new Set());
const fichiersCoches = reactive(new Set());

const miettes = computed(() => {
  const parts = prefixe.value.split("/").filter(Boolean);
  return parts.map((nom, i) => ({ nom, prefixe: parts.slice(0, i + 1).join("/") + "/" }));
});

const nbCoches = computed(() => dossiersCoches.size + fichiersCoches.size);

function notifier() {
  emit("change", { prefixes: [...dossiersCoches], cles: [...fichiersCoches] });
}

async function ouvrir(p = prefixe.value) {
  chargement.value = true;
  try {
    const r = await audio.list(p);
    prefixe.value = r.prefixe;
    dossiers.value = r.dossiers;
    fichiers.value = r.fichiers.filter((f) => f.audio);
  } catch (e) {
    erreur(e);
  } finally {
    chargement.value = false;
  }
}

function basculer(ensemble, valeur) {
  if (ensemble.has(valeur)) ensemble.delete(valeur);
  else ensemble.add(valeur);
  notifier();
}

/* Cases « tout / aucun » : portent sur ce qui est affiché dans le dossier courant. */
const nbAffiches = computed(() => dossiers.value.length + fichiers.value.length);
const nbCochesIci = computed(
  () =>
    dossiers.value.filter((d) => dossiersCoches.has(d.prefixe)).length +
    fichiers.value.filter((f) => fichiersCoches.has(f.cle)).length
);
const toutCoche = computed(() => nbAffiches.value > 0 && nbCochesIci.value === nbAffiches.value);
const partiel = computed(() => nbCochesIci.value > 0 && !toutCoche.value);

function basculerTout() {
  if (toutCoche.value) {
    for (const d of dossiers.value) dossiersCoches.delete(d.prefixe);
    for (const f of fichiers.value) fichiersCoches.delete(f.cle);
  } else {
    for (const d of dossiers.value) dossiersCoches.add(d.prefixe);
    for (const f of fichiers.value) fichiersCoches.add(f.cle);
  }
  notifier();
}

function toutDeselectionner() {
  dossiersCoches.clear();
  fichiersCoches.clear();
  notifier();
}

async function deposer(liste) {
  if (!liste.length) return;
  envoiEnCours.value = true;
  let ok = 0;
  for (const f of liste) {
    try {
      await audio.upload(`${prefixe.value}${f.name}`, f);
      ok++;
    } catch (e) {
      erreur(e);
    }
  }
  envoiEnCours.value = false;
  if (champ.value) champ.value.value = "";
  if (ok) message(`${ok} fichier(s) ajouté(s).`);
  await ouvrir();
}

async function nouveauDossier() {
  const nom = window.prompt("Nom du nouveau dossier :");
  if (!nom) return;
  const propre = nom.trim().replace(/[\\/]+/g, "-");
  if (!propre) return;
  try {
    await audio.mkdir(`${prefixe.value}${propre}/`);
    await ouvrir();
  } catch (e) {
    erreur(e);
  }
}

async function supprimer() {
  const n = nbCoches.value;
  if (!n) return;
  const texte =
    dossiersCoches.size > 0
      ? `Supprimer ${n} élément(s), dont ${dossiersCoches.size} dossier(s) avec tout leur contenu ?`
      : `Supprimer ${n} fichier(s) ?`;
  if (!window.confirm(texte)) return;
  try {
    await audio.remove({ cles: [...fichiersCoches], prefixes: [...dossiersCoches] });
    toutDeselectionner();
    message("Supprimé.");
    await ouvrir();
  } catch (e) {
    erreur(e);
  }
}

function taille(octets) {
  if (!octets) return "";
  return octets > 1048576 ? `${(octets / 1048576).toFixed(1)} Mo` : `${Math.round(octets / 1024)} Ko`;
}

defineExpose({ toutDeselectionner });
onMounted(() => ouvrir(""));
</script>

<template>
  <div class="navigateur-audio">
    <nav class="breadcrumb mb-2" aria-label="chemin">
      <ul>
        <li><a @click.prevent="ouvrir('')">Bibliothèque</a></li>
        <li v-for="m in miettes" :key="m.prefixe">
          <a @click.prevent="ouvrir(m.prefixe)">{{ m.nom }}</a>
        </li>
      </ul>
    </nav>

    <div class="buttons mb-2">
      <label class="button is-small" :class="{ 'is-loading': envoiEnCours }">
        <span class="icon is-small"><i class="fas fa-upload"></i></span>
        <span>Ajouter des fichiers</span>
        <input
          ref="champ"
          type="file"
          multiple
          hidden
          :accept="FORMATS"
          @change="deposer([...$event.target.files])"
        />
      </label>
      <button class="button is-small" type="button" @click="nouveauDossier">
        <span class="icon is-small"><i class="fas fa-folder-plus"></i></span>
        <span>Nouveau dossier</span>
      </button>
      <button
        v-if="!modeSelection"
        class="button is-small is-danger is-light"
        type="button"
        :disabled="!nbCoches"
        @click="supprimer"
      >
        <span class="icon is-small"><i class="fas fa-trash"></i></span>
        <span>Supprimer{{ nbCoches ? ` (${nbCoches})` : "" }}</span>
      </button>
      <button
        v-if="nbCoches"
        class="button is-small is-light"
        type="button"
        @click="toutDeselectionner"
      >
        Tout désélectionner
      </button>
    </div>

    <p v-if="chargement" class="has-text-grey">Chargement…</p>
    <p v-else-if="!dossiers.length && !fichiers.length" class="has-text-grey">Dossier vide.</p>

    <table v-else class="table is-fullwidth is-hoverable is-narrow">
      <thead>
        <tr>
          <th style="width: 2rem">
            <input
              type="checkbox"
              :checked="toutCoche"
              :indeterminate.prop="partiel"
              aria-label="Tout sélectionner ou désélectionner"
              @change="basculerTout"
            />
          </th>
          <th colspan="2" class="has-text-weight-normal has-text-grey">
            <a @click.prevent="basculerTout">{{ toutCoche ? "Aucun" : "Tout sélectionner" }}</a>
            <span class="ml-2">
              {{ nbCochesIci }} / {{ nbAffiches }}
              <template v-if="nbCoches > nbCochesIci"> · {{ nbCoches }} au total</template>
            </span>
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="d in dossiers" :key="d.prefixe">
          <td style="width: 2rem">
            <input
              type="checkbox"
              :checked="dossiersCoches.has(d.prefixe)"
              :aria-label="`Choisir le dossier ${d.nom}`"
              @change="basculer(dossiersCoches, d.prefixe)"
            />
          </td>
          <td colspan="2">
            <a @click.prevent="ouvrir(d.prefixe)">
              <span class="icon"><i class="fas fa-folder"></i></span>
              {{ d.nom }}
            </a>
          </td>
        </tr>
        <tr v-for="f in fichiers" :key="f.cle">
          <td>
            <input
              type="checkbox"
              :checked="fichiersCoches.has(f.cle)"
              :aria-label="`Choisir ${f.nom}`"
              @change="basculer(fichiersCoches, f.cle)"
            />
          </td>
          <td>
            <span class="icon"><i class="fas fa-music"></i></span>
            <a :href="f.url" target="_blank" rel="noreferrer" title="Écouter">{{ f.nom }}</a>
          </td>
          <td class="has-text-grey has-text-right">{{ taille(f.taille) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
