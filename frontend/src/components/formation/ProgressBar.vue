<template>
  <div class="flex items-center gap-3">
    <div
      class="h-2 flex-1 rounded-full bg-gray-200 dark:bg-gray-700 overflow-hidden"
      role="progressbar"
      :aria-valuenow="done"
      aria-valuemin="0"
      :aria-valuemax="total"
      :aria-label="$t('formation.col_progress')"
    >
      <div
        class="h-full rounded-full"
        :class="total > 0 && done >= total ? 'bg-green-600' : 'bg-blue-600'"
        :style="{ width: total ? `${Math.min(100, (done / total) * 100)}%` : '0%' }"
      />
    </div>
    <span class="text-sm text-gray-600 dark:text-gray-300 whitespace-nowrap">
      {{ $t("formation.progress", { done, total }) }}
    </span>
  </div>
</template>

<script setup lang="ts">
defineProps<{ done: number; total: number }>();
</script>
