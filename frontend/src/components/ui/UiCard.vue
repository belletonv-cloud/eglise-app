<template>
  <div class="ui-card bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
    <div v-if="title || $slots.header" class="px-4 py-3 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between gap-3">
      <h3 v-if="title" class="text-sm font-semibold text-gray-800 dark:text-gray-100">{{ title }}</h3>
      <slot name="header" />
    </div>
    <div :class="bodyClass">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
// Carte standard : conteneur cohérent (fond, bordure, ombre, coins) pour les
// blocs de contenu de l'admin. En-tête optionnel (title ou slot header).
withDefaults(defineProps<{ title?: string; bodyClass?: string }>(), {
  bodyClass: 'p-4',
})
</script>
