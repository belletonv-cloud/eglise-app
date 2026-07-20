<template>
  <span
    class="ui-pill inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium"
    :class="toneClasses"
  >
    <slot />
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue'

// Pastille de statut cohérente (confirmé/en attente/refusé/actif/inactif…).
// tone = sémantique, pas couleur brute, pour rester homogène partout.
const props = withDefaults(
  defineProps<{ tone?: 'success' | 'warning' | 'danger' | 'info' | 'neutral' }>(),
  { tone: 'neutral' },
)

const toneClasses = computed(() => {
  switch (props.tone) {
    case 'success':
      return 'bg-green-100 text-green-800 dark:bg-green-900/40 dark:text-green-300'
    case 'warning':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
    case 'danger':
      return 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300'
    case 'info':
      return 'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300'
    default:
      return 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-300'
  }
})
</script>
