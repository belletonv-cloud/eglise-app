<template>
  <div class="max-w-4xl mx-auto">
    <div class="flex flex-wrap items-center justify-between gap-3 mb-6">
      <h1 class="text-2xl font-bold text-gray-800 dark:text-gray-100">{{ $t("formation.manage_title") }}</h1>
      <div class="flex flex-wrap gap-2">
        <router-link to="/formation/gestion/questions" :class="waiting ? ui.primary : ui.secondary">{{ $t("formation.questions") }}<template v-if="waiting"> ({{ waiting }})</template></router-link>
        <router-link to="/formation/gestion/apprenants" :class="ui.secondary">{{ $t("formation.overview_title") }}</router-link>
      </div>
    </div>

    <p v-if="loading" class="text-gray-500 dark:text-gray-400">{{ $t("formation.loading") }}</p>
    <p v-else-if="error" role="alert" class="text-red-700 dark:text-red-400">{{ error }}</p>
    <template v-else>
      <form :class="ui.card" class="mb-6 flex flex-wrap items-end gap-3" @submit.prevent="create">
        <div class="flex-1 min-w-56">
          <label for="new-course" :class="ui.label">{{ $t("formation.new_course") }}</label>
          <input id="new-course" v-model.trim="title" required maxlength="200" :placeholder="$t('formation.title')" :class="ui.input" />
        </div>
        <button type="submit" :class="ui.primary" :disabled="creating">{{ $t("formation.create") }}</button>
      </form>

      <p v-if="!courses.length" class="text-gray-600 dark:text-gray-300">{{ $t("formation.courses_empty") }}</p>
      <ul class="space-y-3">
        <li v-for="c in courses" :key="c.id">
          <router-link :to="`/formation/gestion/${c.id}`" :class="ui.card" class="block hover:border-blue-400">
            <span class="flex items-center gap-3">
              <span class="font-semibold text-gray-800 dark:text-gray-100">{{ c.title }}</span>
              <span
                class="px-2 py-0.5 text-xs rounded-full font-medium"
                :class="c.published ? 'bg-green-100 text-green-800' : 'bg-gray-200 text-gray-700'"
              >{{ $t(c.published ? "formation.published" : "formation.draft") }}</span>
            </span>
            <span class="block mt-1 text-sm text-gray-600 dark:text-gray-300">
              {{ $t("formation.lessons_count", c.lesson_count) }} · {{ $t("formation.learners_count", c.learner_count) }}
              <template v-if="c.learner_count"> · {{ $t("formation.finished_count", { n: c.finished_count }) }}</template>
            </span>
          </router-link>
        </li>
      </ul>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { ui } from "../../components/formation/ui";
import { showToast } from "../../stores/toast";
import { errorText, formationFetch, type Course } from "../../utils/formation";

const { t } = useI18n();
const router = useRouter();
const courses = ref<Course[]>([]);
const loading = ref(true);
const error = ref("");
const waiting = ref(0);
const title = ref("");
const creating = ref(false);

async function create() {
  creating.value = true;
  try {
    const course = await formationFetch<Course>("POST", "/courses", { title: title.value });
    await router.push(`/formation/gestion/${course.id}`);
  } catch (e) {
    showToast(errorText(e, t), "error");
  } finally {
    creating.value = false;
  }
}

onMounted(async () => {
  try {
    courses.value = (await formationFetch("GET", "/courses")).data;
  } catch (e) {
    error.value = errorText(e, t);
  } finally {
    loading.value = false;
  }
  if (error.value) return;
  try {
    waiting.value = (await formationFetch("GET", "/course-messages")).waiting;
  } catch (e) {
    console.warn("Questions non chargées", e);
  }
});
</script>
