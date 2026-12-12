<template>
  <section class="pt-5 border-t border-gray-200 dark:border-gray-800" :aria-label="$t('formation.questions')">
    <h3 class="font-semibold text-gray-800 dark:text-gray-100">{{ $t("formation.ask_title") }}</h3>
    <p class="text-sm text-gray-600 dark:text-gray-300 mt-1">{{ $t("formation.ask_hint") }}</p>
    <p v-if="error" role="alert" class="mt-3 text-sm text-red-700 dark:text-red-400">{{ error }}</p>
    <template v-else>
      <MessageList v-if="messages.length" class="mt-4" :messages="messages" />
      <MessageForm class="mt-4" :label="$t('formation.ask_label')" :submit="$t('formation.send')" :send="send" />
    </template>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { errorText, formationFetch, type ThreadMessage } from "../../utils/formation";
import MessageForm from "./MessageForm.vue";
import MessageList from "./MessageList.vue";

const props = defineProps<{ lessonId: number }>();
const { t } = useI18n();
const messages = ref<ThreadMessage[]>([]);
const error = ref("");
const path = `/member/lessons/${props.lessonId}/messages`;

async function load() {
  try {
    const { data } = await formationFetch("GET", path);
    messages.value = data.map((m: any) => ({ ...m, author: m.mine ? t("formation.you") : m.author }));
  } catch (e) {
    error.value = errorText(e, t);
  }
}

async function send(body: string) {
  await formationFetch("POST", path, { body });
  await load();
}

onMounted(load);
</script>
