<template>
  <div class="max-w-4xl mx-auto">
    <router-link to="/formation/gestion" class="text-sm text-blue-700 dark:text-blue-400 hover:underline">← {{ $t("formation.back_manage") }}</router-link>
    <h1 class="text-2xl font-bold text-gray-800 dark:text-gray-100 mt-2 mb-6">{{ $t("formation.questions") }}</h1>

    <p v-if="loading" class="text-gray-500 dark:text-gray-400">{{ $t("formation.loading") }}</p>
    <p v-else-if="error" role="alert" class="text-red-700 dark:text-red-400">{{ error }}</p>
    <p v-else-if="!threads.length" class="text-gray-600 dark:text-gray-300">{{ $t("formation.questions_empty") }}</p>
    <ul v-else class="space-y-4">
      <li v-for="q in threads" :key="`${q.lesson_id}-${q.member_id}`" :class="ui.card">
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="font-semibold text-gray-800 dark:text-gray-100">{{ q.first_name }} {{ q.last_name }}</h2>
          <span
            class="px-2 py-0.5 rounded-full text-xs font-medium"
            :class="q.waiting ? 'bg-amber-100 text-amber-900' : 'bg-green-100 text-green-800'"
          >{{ $t(q.waiting ? "formation.waiting" : "formation.answered") }}</span>
        </div>
        <p class="text-sm text-gray-600 dark:text-gray-300">{{ q.course_title }} · {{ q.lesson_title }}</p>
        <MessageList class="mt-4" :messages="q.messages.map((m) => ({ ...m, mine: !m.from_learner }))" />
        <MessageForm class="mt-4" :label="$t('formation.answer_label', { name: q.first_name })" :submit="$t('formation.answer')" :send="(body) => answer(q, body)" />
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import MessageForm from "../../components/formation/MessageForm.vue";
import MessageList from "../../components/formation/MessageList.vue";
import { ui } from "../../components/formation/ui";
import { errorText, formationFetch, type ThreadMessage } from "../../utils/formation";

interface Thread {
  lesson_id: number;
  member_id: number;
  first_name: string;
  last_name: string;
  course_title: string;
  lesson_title: string;
  waiting: boolean;
  messages: (Omit<ThreadMessage, "mine"> & { from_learner: boolean })[];
}

const { t } = useI18n();
const threads = ref<Thread[]>([]);
const loading = ref(true);
const error = ref("");

async function load() {
  threads.value = (await formationFetch("GET", "/course-messages")).data;
}

async function answer(q: Thread, body: string) {
  await formationFetch("POST", `/course-lessons/${q.lesson_id}/messages`, { member_id: q.member_id, body });
  await load();
}

onMounted(async () => {
  try {
    await load();
  } catch (e) {
    error.value = errorText(e, t);
  } finally {
    loading.value = false;
  }
});
</script>
