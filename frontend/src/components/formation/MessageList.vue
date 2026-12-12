<template>
  <ul class="space-y-3">
    <li
      v-for="m in messages"
      :key="m.id"
      class="max-w-prose px-4 py-3 rounded-xl text-sm"
      :class="m.mine ? 'ml-6 bg-blue-50 dark:bg-blue-900/30' : 'mr-6 bg-gray-100 dark:bg-gray-800'"
    >
      <p class="text-xs text-gray-600 dark:text-gray-300">
        <span class="font-medium">{{ m.author ?? $t("formation.former_member") }}</span>, {{ date(m.created_at) }}
      </p>
      <p class="mt-1 text-gray-800 dark:text-gray-100 whitespace-pre-line break-words">{{ m.body }}</p>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { useI18n } from "vue-i18n";
import { parseUtc, type ThreadMessage } from "../../utils/formation";

defineProps<{ messages: ThreadMessage[] }>();
const { locale } = useI18n();
const date = (value: string) =>
  parseUtc(value).toLocaleString(locale.value, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
</script>
