<script setup>
/**
 * « Composition 2 colonnes » : le texte à gauche, l'image à droite — ou l'inverse
 * pour le type `composition2inv` (classe `c2-inverse`).
 *
 * Même contenu (`meta`) que la composition classique ; seule la mise en page
 * change. `meta.image` n'est plus un fond mais la colonne de droite.
 * Le texte se réduit automatiquement s'il dépasse de sa colonne.
 */
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { urlImage, urlQrCode } from "@/core/media.js";
import { pointFocal, versObjectPosition } from "@/core/slide-types.js";

const props = defineProps({
  slide: { type: Object, required: true },
  largeurImage: { type: Number, default: 1600 },
});

const meta = computed(() => props.slide.meta || {});

const photo = computed(() =>
  meta.value.image ? urlImage(meta.value.image, { w: props.largeurImage, t: props.slide.updated_at }) : ""
);
const imagePrincipale = computed(() =>
  meta.value.imagePrincipale ? urlImage(meta.value.imagePrincipale, { w: 500 }) : ""
);
const couleurTrait = computed(() =>
  /^#[0-9a-f]{3,8}$/i.test(meta.value.accentColor || "") ? meta.value.accentColor : "#EAB234"
);
const positionImage = computed(() => versObjectPosition(pointFocal(meta.value.objectPosition)));
const qr = computed(() => (meta.value.url ? urlQrCode(meta.value.url) : ""));
const texte = computed(() => (meta.value.texte || "").replaceAll("\n", "<br>"));

/* ---- Ajustement : on réduit le texte tant qu'il dépasse de sa colonne ---- */

const colonne = ref(null);
const contenu = ref(null);
const echelle = ref(1);

async function ajuster() {
  echelle.value = 1;
  await nextTick();
  const col = colonne.value;
  const inner = contenu.value;
  if (!col || !inner) return;
  let e = 1;
  while (inner.scrollHeight > col.clientHeight && e > 0.45) {
    e = Math.round((e - 0.05) * 100) / 100;
    echelle.value = e;
    await nextTick();
  }
}

onMounted(ajuster);
watch(() => [meta.value.titre, meta.value.texte, meta.value.emojiPrincipal, imagePrincipale.value], ajuster);
</script>

<template>
  <div
    class="rendu rendu-c2"
    :class="{ 'c2-inverse': slide.type === 'composition2inv' }"
    :style="{ background: meta.backgroundColor || '#000000' }">
    <div ref="colonne" class="c2-colonne" :style="{ color: meta.color || '#FFFFFF', '--c2-echelle': echelle, '--c2-trait': couleurTrait }">
      <div ref="contenu" class="c2-contenu">
        <div v-if="meta.emojiPrincipal" class="c2-figure c2-emoji">{{ meta.emojiPrincipal }}</div>
        <div v-else-if="imagePrincipale" class="c2-figure c2-illustration">
          <img :src="imagePrincipale" alt="" />
        </div>

        <h1 v-if="meta.titre" class="c2-titre">{{ meta.titre }}</h1>
        <!-- Texte produit par l'éditeur (administrateur identifié), rendu tel quel comme la composition. -->
        <!-- eslint-disable-next-line vue/no-v-html -->
        <div class="c2-corps" v-html="texte"></div>
      </div>
    </div>

    <div class="c2-photo">
      <img v-if="photo" :src="photo" alt="" :style="{ objectFit: meta.fit || 'cover', objectPosition: positionImage }" />
    </div>

    <div v-if="qr" class="rendu-qr">
      <img :src="qr" alt="QR code" />
    </div>
  </div>
</template>
