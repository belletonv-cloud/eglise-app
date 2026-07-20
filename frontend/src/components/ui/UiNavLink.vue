<template>
  <router-link
    :to="to"
    class="ui-nav-link flex items-center gap-3 px-3 py-2 rounded-lg text-gray-700 dark:text-gray-300 hover:bg-blue-50 dark:hover:bg-blue-900/30 hover:text-blue-700 dark:hover:text-blue-400 transition-colors"
    :active-class="exact ? '' : ACTIVE"
    :exact-active-class="exact ? ACTIVE : ''"
  >
    <span class="ui-nav-icon" aria-hidden="true">{{ icon }}</span>
    <span class="truncate">{{ label }}</span>
  </router-link>
</template>

<script setup lang="ts">
// Lien de navigation admin — centralise le style répété ~30 fois dans la
// sidebar. Un seul endroit à faire évoluer (cohérence hover/actif/espacement).
const ACTIVE =
  'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 font-medium'

defineProps<{
  to: string
  icon: string
  label: string
  // exact = surbrillance uniquement sur correspondance stricte (utile pour
  // "/" qui, sinon, resterait actif sur toutes les routes).
  exact?: boolean
}>()
</script>

<style scoped>
.ui-nav-icon {
  width: 1.25rem;
  text-align: center;
  flex-shrink: 0;
}
</style>
