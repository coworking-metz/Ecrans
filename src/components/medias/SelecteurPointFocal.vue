<script setup>
/**
 * Point focal d'une image : on clique (ou on glisse) sur l'image pour indiquer
 * la zone à garder visible quand elle est recadrée. La valeur est une position
 * CSS `object-position` (« 35% 20% »), avec un aperçu du cadrage réel.
 */
import { computed, ref } from "vue";
import { urlImage } from "@/core/media.js";
import { pointFocal, versObjectPosition } from "@/core/slide-types.js";

const props = defineProps({
  /** Valeur `object-position`, ex. « 35% 20% ». */
  modelValue: { type: String, default: "" },
  /** Image d'origine (URL du média). */
  image: { type: String, required: true },
  /** Rapport largeur / hauteur du cadre où l'image sera affichée. */
  ratio: { type: Number, default: 48 / 56.25 },
  /** `cover` ou `contain`, pour que l'aperçu soit fidèle. */
  ajustement: { type: String, default: "cover" },
});

const emit = defineEmits(["update:modelValue"]);

const src = computed(() => urlImage(props.image, { w: 600 }));
const point = computed(() => pointFocal(props.modelValue));
const cadre = ref(null);
let glisse = false;

function placer(e) {
  const r = cadre.value.getBoundingClientRect();
  const x = ((e.clientX - r.left) / r.width) * 100;
  const y = ((e.clientY - r.top) / r.height) * 100;
  emit("update:modelValue", versObjectPosition({ x, y }));
}

function debut(e) {
  glisse = true;
  e.currentTarget.setPointerCapture?.(e.pointerId);
  placer(e);
}
function deplace(e) {
  if (glisse) placer(e);
}
function fin() {
  glisse = false;
}
</script>

<template>
  <div class="field point-focal">
    <label class="label">Point focal</label>
    <div class="point-focal-corps">
      <div
        ref="cadre"
        class="point-focal-image"
        @pointerdown.prevent="debut"
        @pointermove="deplace"
        @pointerup="fin"
        @pointercancel="fin"
      >
        <img :src="src" alt="" draggable="false" />
        <span
          class="point-focal-repere"
          :style="{ left: `${point.x}%`, top: `${point.y}%` }"
        ></span>
      </div>

      <div class="point-focal-apercu">
        <div class="point-focal-cadre" :style="{ aspectRatio: ratio }">
          <img
            :src="src"
            alt=""
            :style="{ objectFit: ajustement, objectPosition: versObjectPosition(point) }"
          />
        </div>
        <p class="help">Aperçu du cadrage</p>
      </div>
    </div>
    <p class="help">
      Cliquez sur l'image pour choisir ce qui doit rester visible :
      {{ Math.round(point.x) }} % / {{ Math.round(point.y) }} %.
      <button
        class="button is-small is-light ml-2"
        type="button"
        :disabled="point.x === 50 && point.y === 50"
        @click="emit('update:modelValue', versObjectPosition({ x: 50, y: 50 }))"
      >
        Centrer
      </button>
    </p>
  </div>
</template>

<style scoped>
.point-focal-corps {
  display: flex;
  gap: 1rem;
  align-items: flex-start;
  flex-wrap: wrap;
}
.point-focal-image {
  position: relative;
  display: inline-block;
  line-height: 0;
  cursor: crosshair;
  touch-action: none;
  user-select: none;
  border-radius: 6px;
  overflow: hidden;
  outline: 1px solid #dbdbdb;
}
.point-focal-image img {
  display: block;
  max-width: 280px;
  max-height: 220px;
  width: auto;
  height: auto;
  pointer-events: none;
}
.point-focal-repere {
  position: absolute;
  width: 22px;
  height: 22px;
  margin: -11px 0 0 -11px;
  border-radius: 50%;
  border: 2px solid #fff;
  background: rgba(234, 178, 52, 0.55);
  box-shadow: 0 0 0 1.5px rgba(0, 0, 0, 0.6), 0 1px 4px rgba(0, 0, 0, 0.5);
  pointer-events: none;
}
.point-focal-cadre {
  width: 110px;
  overflow: hidden;
  border-radius: 4px;
  outline: 1px solid #dbdbdb;
  background: #000;
  line-height: 0;
}
.point-focal-cadre img {
  width: 100%;
  height: 100%;
  display: block;
}
</style>
