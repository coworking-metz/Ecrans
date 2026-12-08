<script setup>
/**
 * Incrustation « en cours de lecture » : pochette, artiste et titre, en bas à
 * droite. Purement visuelle : jamais d'interaction, jamais de blocage.
 */
defineProps({
  morceau: { type: Object, default: null },
  visible: { type: Boolean, default: false },
});
</script>

<template>
  <Transition name="morceau">
    <aside v-if="visible && morceau && (morceau.titre || morceau.artiste)" class="morceau" aria-hidden="true">
      <img v-if="morceau.pochette" class="morceau-pochette" :src="morceau.pochette" alt="" />
      <div v-else class="morceau-pochette morceau-note">♪</div>
      <div class="morceau-texte">
        <div class="morceau-surtitre">Vous écoutez</div>
        <div v-if="morceau.artiste" class="morceau-artiste">{{ morceau.artiste }}</div>
        <div class="morceau-titre">{{ morceau.titre }}</div>
      </div>
    </aside>
  </Transition>
</template>
