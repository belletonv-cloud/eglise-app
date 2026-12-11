<template>
  <div class="max-w-4xl mx-auto">
    <router-link to="/formation/gestion" class="text-sm text-blue-700 dark:text-blue-400 hover:underline">← {{ $t("formation.back_manage") }}</router-link>

    <p v-if="loading" class="mt-4 text-gray-500 dark:text-gray-400">{{ $t("formation.loading") }}</p>
    <p v-else-if="error" role="alert" class="mt-4 text-red-700 dark:text-red-400">{{ error }}</p>
    <template v-else-if="course">
      <h1 class="text-2xl font-bold text-gray-800 dark:text-gray-100 mt-2 mb-4">{{ course.title }}</h1>
      <div class="flex gap-2 mb-6 border-b border-gray-200 dark:border-gray-800">
        <button
          v-for="name in (['content', 'learners'] as const)"
          :key="name"
          type="button"
          :aria-pressed="tab === name"
          class="px-4 py-2 -mb-px border-b-2 font-medium cursor-pointer"
          :class="tab === name ? 'border-blue-600 text-blue-700 dark:text-blue-400' : 'border-transparent text-gray-600 dark:text-gray-300'"
          @click="tab = name"
        >{{ $t(`formation.tab_${name}`) }}</button>
      </div>

      <template v-if="tab === 'learners'">
        <p v-if="!course.published" class="mb-4 p-3 rounded-lg bg-amber-100 text-amber-900 text-sm">{{ $t("formation.draft_warning") }}</p>
        <LearnersPanel :course-id="course.id" />
      </template>

      <div v-else class="space-y-6">
        <form :class="ui.card" class="space-y-4" @submit.prevent="saveCourse">
          <div>
            <label for="course-title" :class="ui.label">{{ $t("formation.title") }}</label>
            <input id="course-title" v-model.trim="form.title" required maxlength="200" :class="ui.input" />
          </div>
          <div>
            <label for="course-description" :class="ui.label">{{ $t("formation.description") }}</label>
            <textarea id="course-description" v-model="form.description" rows="3" maxlength="5000" :class="ui.input" />
          </div>
          <label class="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200"><input v-model="form.published" type="checkbox" /> {{ $t("formation.is_published") }}</label>
          <label class="flex items-center gap-2 text-sm text-gray-800 dark:text-gray-200"><input v-model="form.self_enroll" type="checkbox" /> {{ $t("formation.self_enroll") }}</label>
          <button type="submit" :class="ui.primary" :disabled="saving">{{ $t("formation.save") }}</button>
        </form>

        <section :class="ui.card" class="space-y-4">
          <h2 class="text-lg font-semibold text-gray-800 dark:text-gray-100">{{ $t("formation.lessons") }}</h2>
          <p v-if="!course.lessons.length && editing !== 'new'" class="text-sm text-gray-600 dark:text-gray-300">{{ $t("formation.lessons_empty") }}</p>
          <ol class="divide-y divide-gray-100 dark:divide-gray-800">
            <li v-for="(l, i) in course.lessons" :key="l.id" class="py-3">
              <LessonForm v-if="editing === l.id" :course-id="course.id" :lesson="l" @saved="onLessonSaved" @cancel="editing = null" />
              <div v-else class="flex flex-wrap items-center gap-x-4 gap-y-1">
                <div class="flex-1 min-w-48">
                  <p class="font-medium text-gray-800 dark:text-gray-100">{{ i + 1 }}. {{ l.title }}</p>
                  <p class="text-xs text-gray-500 dark:text-gray-400">{{ summary(l) }}</p>
                </div>
                <button type="button" :class="ui.link" :disabled="i === 0 || moving" :aria-label="`${$t('formation.move_up')} : ${l.title}`" @click="move(i, -1)">↑</button>
                <button type="button" :class="ui.link" :disabled="i === course.lessons.length - 1 || moving" :aria-label="`${$t('formation.move_down')} : ${l.title}`" @click="move(i, 1)">↓</button>
                <button type="button" :class="ui.link" @click="editing = l.id">{{ $t("formation.edit") }}</button>
                <button type="button" :class="ui.danger" @click="deleteLesson(l)">{{ $t("formation.delete") }}</button>
              </div>
            </li>
          </ol>
          <LessonForm v-if="editing === 'new'" :course-id="course.id" @saved="onLessonSaved" @cancel="editing = null" />
          <button v-else type="button" :class="ui.secondary" @click="editing = 'new'">+ {{ $t("formation.add_lesson") }}</button>
        </section>

        <button type="button" :class="ui.danger" @click="deleteCourse">{{ $t("formation.delete_course") }}</button>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRoute, useRouter } from "vue-router";
import LearnersPanel from "../../components/formation/LearnersPanel.vue";
import LessonForm from "../../components/formation/LessonForm.vue";
import { ui } from "../../components/formation/ui";
import { confirmDialog } from "../../stores/confirm";
import { showToast } from "../../stores/toast";
import { errorText, formationFetch, type Course, type Lesson } from "../../utils/formation";

const props = defineProps<{ id: string }>();
const { t } = useI18n();
const router = useRouter();
const course = ref<(Course & { lessons: Lesson[] }) | null>(null);
const form = reactive({ title: "", description: "", published: false, self_enroll: false });
const tab = ref<"content" | "learners">(useRoute().query.onglet === "apprenants" ? "learners" : "content");
const editing = ref<number | "new" | null>(null);
const loading = ref(true);
const saving = ref(false);
const moving = ref(false);
const error = ref("");

function summary(l: Lesson) {
  return [l.video_url && t("formation.has_video"), l.quiz.length && t("formation.has_quiz", l.quiz.length)]
    .filter(Boolean)
    .join(" · ");
}

async function load() {
  course.value = await formationFetch("GET", `/courses/${props.id}`);
}

// Exécute une action et affiche l'erreur éventuelle ; true si elle a réussi.
async function attempt(action: () => Promise<unknown>): Promise<boolean> {
  try {
    await action();
    return true;
  } catch (e) {
    showToast(errorText(e, t), "error");
    return false;
  }
}

async function saveCourse() {
  saving.value = true;
  if (await attempt(() => formationFetch("PUT", `/courses/${props.id}`, form))) {
    showToast(t("formation.saved"));
    await attempt(load);
  }
  saving.value = false;
}

async function onLessonSaved() {
  editing.value = null;
  showToast(t("formation.saved"));
  await attempt(load);
}

async function move(index: number, delta: number) {
  const ids = course.value!.lessons.map((l) => l.id);
  ids.splice(index + delta, 0, ...ids.splice(index, 1));
  moving.value = true;
  await attempt(async () => {
    await formationFetch("PUT", `/courses/${props.id}/lesson-order`, { lesson_ids: ids });
    await load();
  });
  moving.value = false;
}

async function deleteLesson(l: Lesson) {
  if (!(await confirmDialog(t("formation.delete_lesson_confirm", { title: l.title })))) return;
  await attempt(async () => {
    await formationFetch("DELETE", `/course-lessons/${l.id}`);
    await load();
  });
}

async function deleteCourse() {
  if (!(await confirmDialog(t("formation.delete_course_confirm", { title: course.value!.title })))) return;
  if (await attempt(() => formationFetch("DELETE", `/courses/${props.id}`))) await router.push("/formation/gestion");
}

onMounted(async () => {
  try {
    await load();
    const c = course.value!;
    Object.assign(form, {
      title: c.title,
      description: c.description ?? "",
      published: !!c.published,
      self_enroll: !!c.self_enroll,
    });
  } catch (e) {
    error.value = errorText(e, t);
  } finally {
    loading.value = false;
  }
});
</script>
