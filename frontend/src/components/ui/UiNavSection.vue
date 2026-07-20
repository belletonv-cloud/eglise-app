<template>
  <div>
    <!-- En-tête de section : statique (non repliable) ou bouton repliable -->
    <div class="pt-2 pb-1">
      <component
        :is="collapsible ? 'button' : 'div'"
        :type="collapsible ? 'button' : undefined"
        class="w-full flex items-center justify-between px-3"
        :class="collapsible ? 'cursor-pointer select-none' : ''"
        :aria-expanded="collapsible ? String(expanded) : undefined"
        @click="collapsible ? emit('toggle') : undefined"
      >
        <p class="text-xs font-semibold text-gray-400 uppercase tracking-wider">
          {{ title }}
        </p>
        <svg
          v-if="collapsible"
          :class="{ 'rotate-180': expanded }"
          class="w-3 h-3 text-gray-400 transition-transform duration-200"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
        </svg>
      </component>
    </div>
    <div v-show="!collapsible || expanded" class="space-y-0.5">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
// Section de navigation : titre + liste de liens (slot). Repliable ou non.
// Extrait le motif d'en-tête dupliqué pour chaque section de la sidebar.
defineProps<{
  title: string
  collapsible?: boolean
  expanded?: boolean
}>()

const emit = defineEmits<{ toggle: [] }>()
</script>
